/// <reference types="vite/client" />
import type { PythonRunner } from './runner/controller'

// Exposed for the browser tests (ticket 07); set in main.tsx.
declare global {
  interface Window {
    algoviz?: { runner: PythonRunner }
  }
}
