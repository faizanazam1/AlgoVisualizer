// The page (DESIGN.md section 10; D26, D45, D79–D81, D101, D105; tickets 58, 74 and 78). A header bar, then two columns from
// the lg breakpoint (1024 px): on the left Run and the Examples box, the code panel, Output and the step bar (kept at the
// bottom of the column), kept in view while the right column scrolls; on the right, above the Cards, a toggle for the call stack
// and the recursion tree (ticket 78) beside the folded row (ticket 79; both moved up by ticket 80), then the Cards and the
// legend (ticket 62).
// "Hide code" hides the code panel, and on a desktop narrows the left column so the Cards get the room. Below lg the
// columns stack (code, step bar, visualization, Output); below md (768 px) the step bar is fixed to the bottom and a swipe
// steps (ticket 28).
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { ChevronDown, ChevronUp, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { DEFAULT_CODE } from './app/store'
import { Controls, RunButton, ShareButton } from './ui/Controls'
import { GalleryMenu } from './ui/Gallery'
import { Canvas, FoldedRow } from './ui/Canvas'
import { Banners, CallStack, CallStubNotice, Output } from './ui/Panels'
import { RecursionTreePanel } from './views/RecursionTreeView'
import { Legend } from './ui/Legend'
import { isButton, isTextEntry, keyboardAction } from './ui/keyboard'
import { useSwipeSteps } from './ui/useSwipeSteps'
import { useApp } from './ui/useApp'
import { BUTTON, PANEL } from './ui/buttons'
import type { PythonRunner } from './runner/controller'
import { MotionMs } from './views/useMotion'

// CodeMirror (the editor and its Python language support) is most of the bundle and is not needed for the first paint, so it
// is its own chunk, loaded when the page opens (DESIGN.md section 18, ticket 31).
const Editor = lazy(() => import('./ui/Editor').then((module) => ({ default: module.Editor })))

// The header bar's height plus the gap under it: where sticky panels stop.
const STICKY_TOP = 'top-[72px]'

function Logo() {
  return (
    <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 shadow-[0_0_18px_-4px_rgb(56_189_248/0.7)]">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#04121c" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 18 10 6l4 8 2-4 4 8" />
      </svg>
    </span>
  )
}

export default function App({ runner }: { runner: PythonRunner }) {
  const { scene, dispatch, run, loadExample, transitionMs } = useApp(runner)
  // "Hide code" (tickets 28 and 58): hides the code panel; on a desktop the left column narrows too.
  const [codeOpen, setCodeOpen] = useState(true)
  const visualization = useRef<HTMLElement>(null)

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

  // Run brings the visualization into view (ticket 58): the step bar at the top of the window, unless it already sits in
  // the top part of it.
  const runAndReveal = () => {
    run()
    const section = visualization.current
    if (!section) return
    const top = section.getBoundingClientRect().top
    if (top < 0 || top > window.innerHeight * 0.4) section.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="min-h-screen bg-page text-neutral-100 max-md:pb-40">
      <header className="z-40 border-b md:sticky md:top-0 border-line-soft bg-page/85 backdrop-blur-md">
        <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 lg:px-6">
          <div className="flex items-center gap-2.5">
            <Logo />
            <h1 className="text-[15px] font-semibold tracking-tight">AlgoVisualizer</h1>
          </div>
          <div className="flex-1" />
          {/* The Python status is read out but not shown (ticket 75, D102); while Python loads, Run says so. */}
          <p data-testid="python-status" role="status" className="sr-only">
            {scene.status}
          </p>
          <button
            type="button"
            data-testid="code-toggle"
            aria-expanded={codeOpen}
            aria-controls="code-panel"
            onClick={() => setCodeOpen((open) => !open)}
            className={`${BUTTON} h-9 max-md:h-10`}
          >
            {codeOpen ? <PanelLeftClose aria-hidden="true" size={16} /> : <PanelLeftOpen aria-hidden="true" size={16} />}
            {codeOpen ? 'Hide code' : 'Show code'}
          </button>
          <ShareButton share={scene.share} />
        </div>
      </header>

      <main className="flex flex-col gap-5 px-4 py-5 lg:px-6">
        <Banners banners={scene.banners} />
        <div
          className={`grid grid-cols-[minmax(0,1fr)] gap-5 ${
            codeOpen ? 'lg:grid-cols-[minmax(0,36fr)_minmax(0,64fr)]' : 'lg:grid-cols-[20rem_minmax(0,1fr)]'
          }`}
        >
          {/* The left column. Below lg it dissolves (display: contents) so its parts can sit before and after the
              visualization in the one column. */}
          <div
            className={`flex min-w-0 flex-col gap-4 max-lg:contents lg:sticky ${STICKY_TOP} lg:max-h-[calc(100vh-88px)] lg:self-start lg:overflow-y-auto lg:pb-1`}
          >
            <section className="flex min-w-0 shrink-0 flex-col gap-3 max-lg:order-1">
              <div className="flex items-center gap-2.5">
                <RunButton run={scene.run} onRun={runAndReveal} />
                <GalleryMenu gallery={scene.gallery} onPick={loadExample} />
              </div>
              <div id="code-panel" className={`flex min-w-0 flex-col gap-3 ${codeOpen ? '' : 'hidden'}`}>
                {scene.callStub && <CallStubNotice stub={scene.callStub} dispatch={dispatch} />}
                <div
                  className={`${PANEL} overflow-hidden lg:[--algoviz-editor-height:clamp(14rem,calc(100vh_-_34rem),40rem)]`}
                  aria-label="Code"
                  role="group"
                >
                  <div className="flex h-10 items-center gap-2.5 border-b border-line-soft px-4">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-400">Code</span>
                    <span className="truncate text-xs text-neutral-500">Click a line number to run to that line</span>
                  </div>
                  <Suspense
                    fallback={
                      <p role="status" className="flex items-center px-4 text-sm text-neutral-500" style={{ minHeight: 'var(--algoviz-editor-height, 22rem)' }}>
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
              </div>
            </section>
            <Output text={scene.stdout} className="shrink-0 max-lg:order-4" />
            {/* The step bar (ticket 74): under Output on a desktop, kept at the bottom of the left column; at the top of
                the visualization below lg; fixed to the bottom on a phone. */}
            <div
              className={`${PANEL} z-20 shrink-0 max-lg:order-2 md:max-lg:sticky md:max-lg:top-[72px] md:shadow-[0_12px_24px_-12px_rgb(0_0_0/0.8)] lg:sticky lg:bottom-0 lg:shadow-[0_-12px_24px_-12px_rgb(0_0_0/0.8)] max-md:contents`}
            >
              <Controls scene={scene} dispatch={dispatch} />
            </div>
          </div>

          <section ref={visualization} aria-label="Visualization" className="flex min-w-0 scroll-mt-[72px] flex-col gap-4 max-lg:order-3">
            <MotionMs.Provider value={transitionMs}>
              {/* Above the Cards (ticket 80, D107): the call stack toggle and the folded row, then the panels when open. The call
                  stack and the recursion tree are closed on every page load, and closing them clears the chosen Frame (ticket 78,
                  D105); the panels are not rendered while closed. */}
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="frames-toggle"
                    aria-expanded={scene.framesOpen}
                    aria-controls="frames-panels"
                    onClick={() => dispatch({ type: 'framesToggled' })}
                    className={`${BUTTON} h-9 shrink-0 max-md:h-10`}
                  >
                    {scene.framesOpen ? <ChevronUp aria-hidden="true" size={16} /> : <ChevronDown aria-hidden="true" size={16} />}
                    {scene.framesOpen ? 'Hide call stack and recursion tree' : 'Show call stack and recursion tree'}
                  </button>
                  {scene.canvas.folded !== null && <FoldedRow folded={scene.canvas.folded} dispatch={dispatch} />}
                </div>
                {/* `empty:hidden` takes the panel out of the column (and its gap) while it has nothing in it. */}
                <div id="frames-panels" className="flex flex-col gap-4 empty:hidden">
                  {scene.framesOpen && (
                    <>
                      <CallStack rows={scene.callStack} dispatch={dispatch} className={PANEL} />
                      <RecursionTreePanel tree={scene.recursion} dispatch={dispatch} />
                    </>
                  )}
                </div>
              </div>
              <div
                data-testid="canvas"
                data-preview={scene.preview === null ? undefined : 'true'}
                className="algoviz-canvas min-w-0"
                style={{ '--algoviz-ms': `${transitionMs}ms` } as CSSProperties}
              >
                <Canvas canvas={scene.canvas} dispatch={dispatch} />
              </div>
            </MotionMs.Provider>
            <Legend marks={scene.legend} />
          </section>
        </div>
      </main>
    </div>
  )
}
