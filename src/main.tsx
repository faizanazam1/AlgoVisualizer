import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import App from './App.tsx'
import { PythonRunner } from './runner/controller'

// One controller per page: it starts loading Pyodide as soon as the page opens (DESIGN.md section 10).
const runner = new PythonRunner()
window.algoviz = { runner }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App runner={runner} />
  </StrictMode>,
)
