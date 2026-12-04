// The page (DESIGN.md section 10, D26, D45): editor on the left; on the right the step bar, the Value strip, the canvas with
// the call stack beside it, and the recursion tree; the output below the editor. Below the md breakpoint (768 px, DESIGN.md
// section 18) it is one column: the code panel can be collapsed, the step bar is fixed to the bottom, and a swipe steps.
import { lazy, Suspense, useEffect, useState, type CSSProperties } from 'react'
import { DEFAULT_CODE } from './app/store'
import { Controls, PlaybackRow, RunButton } from './ui/Controls'
import { GalleryMenu } from './ui/Gallery'
import { Canvas } from './ui/Canvas'
import { Banners, CallStack, CallStubNotice, Output, ValueStrip } from './ui/Panels'
import { RecursionTreePanel } from './views/RecursionTreeView'
import { isButton, isTextEntry, keyboardAction } from './ui/keyboard'
import { useSwipeSteps } from './ui/useSwipeSteps'
import { useApp } from './ui/useApp'
import type { PythonRunner } from './runner/controller'

// CodeMirror (the editor and its Python language support) is most of the bundle and is not needed for the first paint, so it
// is its own chunk, loaded when the page opens (DESIGN.md section 18, ticket 31).
const Editor = lazy(() => import('./ui/Editor').then((module) => ({ default: module.Editor })))

export default function App({ runner }: { runner: PythonRunner }) {
  const { scene, dispatch, run, loadExample, transitionMs } = useApp(runner)
  // On a phone the code panel can be collapsed to leave room for the canvas (ticket 28). On a desktop it is always shown.
  const [codeOpen, setCodeOpen] = useState(true)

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

  useSwipeSteps(dispatch)

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col gap-4 p-4 text-neutral-900 max-md:pb-48 dark:bg-neutral-950 dark:text-neutral-100">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold">AlgoVisualizer</h1>
        <div className="flex items-center gap-2">
          {scene.loading && <progress aria-label="Loading Python" className="h-2 w-24 accent-emerald-600" />}
          <p data-testid="python-status" role="status" className={`text-sm ${scene.loading ? 'font-medium text-neutral-800 dark:text-neutral-200' : 'text-neutral-500'}`}>
            {scene.status}
          </p>
        </div>
      </header>
      <Banners banners={scene.banners} />
      <div className="grid gap-4 grid-cols-[minmax(0,1fr)] lg:grid-cols-2">
        <section className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <RunButton run={scene.run} onRun={run} />
            <GalleryMenu gallery={scene.gallery} onPick={loadExample} />
            <button
              type="button"
              data-testid="code-toggle"
              aria-expanded={codeOpen}
              aria-controls="code-panel"
              onClick={() => setCodeOpen((open) => !open)}
              className="min-h-10 rounded border border-neutral-400 px-3 text-sm hover:bg-neutral-100 md:hidden dark:border-neutral-600 dark:hover:bg-neutral-800"
            >
              {codeOpen ? 'Hide code' : 'Show code'}
            </button>
          </div>
          <div id="code-panel" className={`flex min-w-0 flex-col gap-3 ${codeOpen ? '' : 'max-md:hidden'}`}>
            {scene.callStub && <CallStubNotice stub={scene.callStub} dispatch={dispatch} />}
            <Suspense
              fallback={
                <p role="status" className="flex items-center rounded border border-neutral-300 p-3 text-sm text-neutral-500 dark:border-neutral-700" style={{ minHeight: '22rem' }}>
                  Loading editor…
                </p>
              }
            >
              <Editor
                initialCode={DEFAULT_CODE}
                marks={scene.editor.marks}
                replacement={scene.editor.replacement}
                onChange={(code) => dispatch({ type: 'codeEdited', code })}
                onLineClick={(line) => dispatch({ type: 'runToLine', line })}
              />
            </Suspense>
          </div>
          <Output text={scene.stdout} />
        </section>
        <section className="flex min-w-0 flex-col gap-3">
          <Controls scene={scene} dispatch={dispatch} />
          <PlaybackRow scene={scene} dispatch={dispatch} />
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
