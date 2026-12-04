// The page (DESIGN.md section 10, D26): editor on the left; on the right the Value strip, the canvas with the call
// stack beside it; the output below the editor. Stacks in one column on narrow screens (full mobile layout is later).
import { useEffect, type CSSProperties } from 'react'
import { DEFAULT_CODE } from './app/store'
import { Editor } from './ui/Editor'
import { Controls, RunButton } from './ui/Controls'
import { GalleryMenu } from './ui/Gallery'
import { Canvas } from './ui/Canvas'
import { Banners, CallStack, CallStubNotice, Output, ValueStrip } from './ui/Panels'
import { RecursionTreePanel } from './views/RecursionTreeView'
import { isButton, isTextEntry, keyboardAction } from './ui/keyboard'
import { useApp } from './ui/useApp'
import type { PythonRunner } from './runner/controller'

export default function App({ runner }: { runner: PythonRunner }) {
  const { scene, dispatch, run, loadExample, transitionMs } = useApp(runner)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTextEntry(event.target)) return
      if (event.key === ' ' && isButton(event.target)) return
      const action = keyboardAction(event)
      if (!action) return
      event.preventDefault()
      dispatch(action)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dispatch])

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col gap-4 p-4 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold">AlgoVisualizer</h1>
        <p data-testid="python-status" className="text-sm text-neutral-500">
          {scene.status}
        </p>
      </header>
      <Banners banners={scene.banners} />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center gap-3">
            <RunButton run={scene.run} onRun={run} />
            <GalleryMenu gallery={scene.gallery} onPick={loadExample} />
          </div>
          {scene.callStub && <CallStubNotice stub={scene.callStub} dispatch={dispatch} />}
          <Editor
            initialCode={DEFAULT_CODE}
            marks={scene.editor.marks}
            replacement={scene.editor.replacement}
            onChange={(code) => dispatch({ type: 'codeEdited', code })}
            onLineClick={(line) => dispatch({ type: 'runToLine', line })}
          />
          <Output text={scene.stdout} />
        </section>
        <section className="flex min-w-0 flex-col gap-3">
          <Controls scene={scene} dispatch={dispatch} />
          <ValueStrip values={scene.values} />
          <div className="flex min-w-0 flex-col gap-3 xl:flex-row">
            <div
              data-testid="canvas"
              data-preview={scene.preview === null ? undefined : 'true'}
              className="algoviz-canvas min-h-64 min-w-0 flex-1 rounded border border-dashed border-neutral-300 p-3 dark:border-neutral-700"
              style={{ '--algoviz-ms': `${transitionMs}ms` } as CSSProperties}
            >
              <Canvas canvas={scene.canvas} dispatch={dispatch} />
            </div>
            <CallStack rows={scene.callStack} dispatch={dispatch} />
          </div>
          <RecursionTreePanel tree={scene.recursion} dispatch={dispatch} />
        </section>
      </div>
    </main>
  )
}
