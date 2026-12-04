// Main-thread controller for the Python worker (DESIGN.md sections 3, 9; ADR-0004; ticket 07).
// It starts a worker as soon as it is constructed, runs one program at a time, and enforces the wall-clock
// watchdog: after RUN_TIMEOUT_MS the worker is terminated and a fresh one is started in the background.
// No spare worker, no SharedArrayBuffer, no interrupt buffer.
import type { Trace } from '../trace/types'
import { RUN_TIMEOUT_MS } from './config'
import type { LimitOverrides, WorkerRequest, WorkerResponse } from './protocol'

export type RunnerPhase = 'loading-pyodide' | 'loading-tracer' | 'ready' | 'running' | 'restarting' | 'failed'

export interface RunnerStatus {
  phase: RunnerPhase
  steps: number // Steps committed so far in the current run; 0 when not running
  message?: string // why loading failed
}

export type RunOutcome = { kind: 'trace'; trace: Trace } | { kind: 'timeout' } | { kind: 'crash'; message: string }

export interface PythonRunnerOptions {
  timeoutMs?: number
  createWorker?: () => Worker
}

export function defaultCreateWorker(): Worker {
  return new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
}

// The text the page shows for a status.
export function statusLabel(status: RunnerStatus): string {
  switch (status.phase) {
    case 'loading-pyodide':
      return 'Loading Python…'
    case 'loading-tracer':
      return 'Loading the tracer…'
    case 'ready':
      return 'Ready'
    case 'running':
      return `Running… ${status.steps.toLocaleString('en-US')} Steps`
    case 'restarting':
      return 'Restarting Python…'
    case 'failed':
      return `Python failed to load: ${status.message ?? 'unknown error'}`
  }
}

export class PythonRunner {
  private worker: Worker | null = null
  private status: RunnerStatus = { phase: 'loading-pyodide', steps: 0 }
  private readonly listeners = new Set<(status: RunnerStatus) => void>()
  private queued: { request: WorkerRequest; resolve: (outcome: RunOutcome) => void } | null = null
  private active: { resolve: (outcome: RunOutcome) => void; timer?: ReturnType<typeof setTimeout> } | null = null
  private readonly timeoutMs: number
  private readonly createWorker: () => Worker

  constructor(options: PythonRunnerOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? RUN_TIMEOUT_MS
    this.createWorker = options.createWorker ?? defaultCreateWorker
    this.spawn('loading-pyodide')
  }

  getStatus(): RunnerStatus {
    return this.status
  }

  // Calls the listener at once with the current status, then on every change. Returns an unsubscribe function.
  subscribe(listener: (status: RunnerStatus) => void): () => void {
    this.listeners.add(listener)
    listener(this.status)
    return () => {
      this.listeners.delete(listener)
    }
  }

  // Runs `code` under the tracer. A run requested while the worker is still loading waits for it; the watchdog
  // clock starts only when the run message is posted. A second run while one is in flight or queued is rejected.
  run(code: string, limits?: LimitOverrides): Promise<RunOutcome> {
    if (this.active || this.queued) {
      return Promise.reject(new Error('A run is already in progress.'))
    }
    return new Promise((resolve) => {
      this.queued = { request: { type: 'run', code, limits }, resolve }
      if (this.status.phase === 'failed') {
        this.restart()
      } else if (this.status.phase === 'ready') {
        this.dispatch()
      }
    })
  }

  private spawn(phase: 'loading-pyodide' | 'restarting'): void {
    const worker = this.createWorker()
    this.worker = worker
    this.setStatus({ phase, steps: 0, message: undefined })
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      if (this.worker === worker) this.onMessage(event.data)
    }
    worker.onerror = (event: ErrorEvent) => {
      if (this.worker === worker) this.onCrash(event.message || 'the Python worker crashed')
    }
  }

  private restart(): void {
    this.terminateWorker()
    this.spawn('restarting')
  }

  private terminateWorker(): void {
    this.worker?.terminate()
    this.worker = null
  }

  private dispatch(): void {
    const queued = this.queued
    const worker = this.worker
    if (!queued || !worker) return
    this.queued = null
    this.active = { resolve: queued.resolve }
    this.setStatus({ phase: 'running', steps: 0 })
    worker.postMessage(queued.request)
    this.active.timer = setTimeout(() => this.onTimeout(worker), this.timeoutMs)
  }

  private onTimeout(worker: Worker): void {
    if (this.worker !== worker || !this.active) return
    this.finish({ kind: 'timeout' })
    this.restart()
  }

  private onMessage(message: WorkerResponse): void {
    switch (message.type) {
      case 'stage':
        if (this.status.phase === 'loading-pyodide' || this.status.phase === 'loading-tracer') {
          this.setStatus({ phase: message.stage })
        }
        return
      case 'ready':
        if (this.status.phase !== 'ready' && this.status.phase !== 'running') {
          this.setStatus({ phase: 'ready', steps: 0 })
          this.dispatch()
        }
        return
      case 'failed':
        this.onLoadFailed(message.message)
        return
      case 'progress':
        if (this.active) this.setStatus({ steps: message.steps })
        return
      case 'done':
        this.onDone(message.traceJson)
        return
      case 'error':
        this.onCrash(message.message)
        return
    }
  }

  private onDone(traceJson: string): void {
    if (!this.active) return
    let trace: Trace
    try {
      trace = JSON.parse(traceJson) as Trace
    } catch (error) {
      this.onCrash(`the Trace could not be read: ${error instanceof Error ? error.message : String(error)}`)
      return
    }
    this.finish({ kind: 'trace', trace })
    this.setStatus({ phase: 'ready', steps: 0 })
  }

  // A worker error event, or an internal error from the worker: the run is lost and Pyodide is restarted.
  private onCrash(message: string): void {
    if (this.active) {
      this.finish({ kind: 'crash', message })
      this.restart()
    } else if (this.status.phase === 'ready') {
      this.restart()
    } else {
      this.onLoadFailed(message)
    }
  }

  private onLoadFailed(message: string): void {
    this.terminateWorker()
    this.setStatus({ phase: 'failed', steps: 0, message })
    const queued = this.queued
    if (queued) {
      this.queued = null
      queued.resolve({ kind: 'crash', message: `Python failed to load: ${message}` })
    }
  }

  private finish(outcome: RunOutcome): void {
    const active = this.active
    if (!active) return
    this.active = null
    clearTimeout(active.timer)
    active.resolve(outcome)
  }

  private setStatus(patch: Partial<RunnerStatus>): void {
    this.status = { ...this.status, ...patch }
    for (const listener of this.listeners) listener(this.status)
  }
}
