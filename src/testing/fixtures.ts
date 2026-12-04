// Test helper: loads the golden Trace fixtures (fixtures/traces, DESIGN.md section 13). Not part of the app bundle.
/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { initialState, reducer, type AppState } from '../app/store'
import type { Trace } from '../trace/types'

const TRACES = fileURLToPath(new URL('../../fixtures/traces/', import.meta.url))

export function fixtureNames(): string[] {
  return readdirSync(TRACES)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -'.json'.length))
    .sort()
}

export function loadFixture(name: string): Trace {
  return JSON.parse(readFileSync(join(TRACES, `${name}.json`), 'utf8')) as Trace
}

// The state after a run of `trace` finished, with the editor holding the code that was run (so it is not stale).
export function openTrace(trace: Trace, state: AppState = initialState(trace.code)): AppState {
  const running = reducer(state, { type: 'runRequested' })
  return reducer(running, { type: 'runFinished', outcome: { kind: 'trace', trace } })
}
