// Runner constants (DESIGN.md sections 3, 9; ADR-0004). One place to change them.

// Pyodide is loaded from jsDelivr at runtime, not bundled (D2). Pinned to the exact devDependency version.
export const PYODIDE_VERSION = '314.0.8'
export const PYODIDE_BASE_URL = `https://cdn.jsdelivr.net/npm/pyodide@${PYODIDE_VERSION}/`

// Wall-clock watchdog for one run (DESIGN.md section 9). Starts when the run message is posted.
export const RUN_TIMEOUT_MS = 5000

// The tracer's package name inside the Pyodide filesystem (ticket 07).
export const TRACER_PACKAGE = 'algoviz_tracer'
