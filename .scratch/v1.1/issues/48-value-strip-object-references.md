# 48: Object references in the Value strip

Status: ready-for-human
Blocked by: none
Stage: v1.1

## What to build

The Value strip leaves out every local that refers to a Heap object, and counts them in one line: "2 objects are drawn on the canvas." (`src/app/scene.ts`, `hiddenObjects`). That was ticket 08's placeholder (§18, ticket 08 item (a)). Two things are off: the line does not say which variables it means, and it says "drawn on the canvas" also when that object's Card is hidden.

## Decision needed

- Option 1 (recommended): name them. The line lists the variables, in local order, with their Card: "head, curr: on the canvas". A variable whose Card is hidden is listed apart ("node: on a hidden Card"), so the user knows to show it again. No drawing in the strip.
- Option 2: draw each reference as a Chip in the strip (ticket 17's Chip, with its hover highlight). More useful on a crowded canvas, more UI.
- Option 3: leave it as it is.

## Acceptance criteria (for option 1)

- [ ] Vitest through the store: the names are listed in local order, and a variable on a hidden Card is listed as hidden.
- [ ] The Selected Frame rule (D61) applies: the strip lists the Selected Frame's variables.
- [ ] Playwright: the line is visible and names the variables in one gallery program.
- [ ] `npm test` and Playwright pass.

## References

DESIGN.md §5 (Value strip), §18 (ticket 08 item (a); ticket 15 "references are counted there, not drawn"). `src/app/scene.ts`, `src/ui/Panels.tsx`.

## Decision

Waiting for the user.
