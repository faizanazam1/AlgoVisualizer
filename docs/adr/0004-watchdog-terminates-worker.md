# A watchdog terminates the worker instead of using Pyodide's interrupt

Runaway code is stopped by a wall-clock watchdog that calls `worker.terminate()` and starts a fresh worker, not by Pyodide's interrupt buffer. The interrupt buffer needs SharedArrayBuffer, which needs COOP/COEP response headers. This was first forced by GitHub Pages, which can't set headers. Cloudflare (D53) can, through a `_headers` file, so this is now a choice: pure-Python infinite loops already hit the 20,000-Step cap and keep a partial Trace, so timeouts are mostly runaways inside C code (`sum(range(10**12))`), which the interrupt can't stop anyway, because it is only checked between Python bytecodes. Adding COOP/COEP would also force every cross-origin resource, including Pyodide from jsDelivr, to meet cross-origin embedding rules, for little gain.

## Consequences

- A timeout loses the in-progress Trace and costs a Pyodide reload; the UI shows "Restarting Python…". No spare worker is kept warm, because it would double memory use.
- Revisit if the limits suite shows timeouts happening in Python code (for example, a slow tracer on large heaps): then add COOP/COEP headers and the interrupt buffer as a first layer that keeps the partial Trace, with the watchdog still as the backstop.
