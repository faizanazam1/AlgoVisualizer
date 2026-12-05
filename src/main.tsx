import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import App from './App.tsx'
import { PythonRunner } from './runner/controller'
import { ErrorBoundary } from './ui/ErrorBoundary'

// A tab opened before a deploy asks for code chunks that are gone (ticket 76, D103): reload once to get the new version. The
// flag stops a reload loop when the chunk is missing for another reason; the error boundary then shows a message instead.
const RELOADED = 'algoviz-reloaded-for-chunk'
window.addEventListener('vite:preloadError', (event) => {
  if (sessionStorage.getItem(RELOADED)) return
  event.preventDefault()
  sessionStorage.setItem(RELOADED, '1')
  window.location.reload()
})
window.addEventListener('load', () => setTimeout(() => sessionStorage.removeItem(RELOADED), 10_000))

// One controller per page: it starts loading Pyodide as soon as the page opens (DESIGN.md section 10).
const runner = new PythonRunner()
window.algoviz = { runner }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App runner={runner} />
    </ErrorBoundary>
  </StrictMode>,
)
