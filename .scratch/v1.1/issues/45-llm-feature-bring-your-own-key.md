# 45: LLM explanation feature (bring your own key)

Status: ready-for-human
Blocked by: none
Stage: v1.1

## What to build

The LLM feature is out of v1 (D19, D20): an optional explanation of a Step or a Trace, using the user's own API key, so the app holds no shared key. It would send the code and the Step's facts to a model provider from the browser. It is not designed yet, and it needs a product decision before any code, because it adds a network call, a secret the user supplies, and a new dependency or hand-written client.

## Decision needed

- Option 1: a single "Explain this Step" button that sends the code and the current Step's facts (no heap dump beyond the Step's Cards) to one provider, with the key kept in the browser's session storage only, and never in a share link (D49). Recommended as the first slice: small, and the privacy rule is easy to state.
- Option 2: a chat panel over the whole Trace. Larger, needs token budgeting against the 20 MB Trace cap, and a longer privacy statement.
- Option 3: keep it out of the product.

Also decide the provider (one, chosen by the user) and whether to add an SDK. CLAUDE.md requires asking before adding any dependency, so the default is a direct `fetch` with no SDK.

## Acceptance criteria (for option 1, once decided)

- [ ] The key is entered by the user, held in session storage, and never written to the share link, the Trace, or the server.
- [ ] A Vitest test checks the request body contains only the code and the Step's facts (no full Trace).
- [ ] A Playwright test with a stubbed provider checks the button, the loading state, and the error state when the request fails.
- [ ] The user's approval is recorded for any new dependency before it is added.
- [ ] `npm test` and Playwright pass.

## References

DESIGN.md §18, "Graph Views, '+ Add view' and the LLM feature: after v1." D19 (LLM feature later, bring-your-own-key), D20 (v1 excludes it), D49 (share links must not carry secrets). CLAUDE.md Stack rule (ask before adding a dependency).

## Decision

Deferred to the user: needs the user's call on API keys, privacy and any SDK. Recommendation: one "Explain this Step" button, key in session storage only, direct fetch.

User (2026-12-04): skipped for now; the user may take it up separately. Agents do not build it. Note for whoever does: the project is TypeScript, so the Claude API's default client is the official `@anthropic-ai/sdk` (browser use needs its `dangerouslyAllowBrowser` option), and a raw `fetch` needs the `anthropic-dangerous-direct-browser-access: true` header; either way the dependency or network call needs the user's approval first (CLAUDE.md Stack rule).
