# 48: Object references in the Value strip

Status: ready-for-agent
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

User (2026-12-04): option 1, name them. Status set to ready-for-agent.

**Model (`src/app/scene.ts`).** Replace `values.hiddenObjects: number` with `values.objects: { onCanvas: string[]; hidden: string[] }`: the Selected Frame's local names whose Value is a `ref`, in local order (D61). A name goes in `hidden` when the Structure holding that Heap object has a Card the user hid (the hide pref in `cardPrefs`); otherwise in `onCanvas` (greyed Cards and objects drawn as Chips included). Names filtered out of the strip today (D32) stay out.

**Text (`src/ui/Panels.tsx`).** Replace the "N objects are drawn on the canvas." line with up to two lines, `On the canvas: head, curr` (`data-testid="strip-objects"`) and `On hidden Cards: node` (`data-testid="strip-hidden-objects"`), each shown only when its list is non-empty. The empty-strip placeholder shows only when there are no items and both lists are empty.

**Tests.** Vitest through the store: update the existing tests that assert `hiddenObjects` to the new shape; add one with a hidden Card and one with a Selected Frame other than the innermost. Playwright: in one gallery program (reverse linked list), `On the canvas:` lists the right names, and hiding that Card moves them to `On hidden Cards:`.
