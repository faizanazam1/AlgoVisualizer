# 31: Set members with equal capped values are not merged

Status: ready-for-agent
Blocked by: none
Stage: v1.1

## What to build

`_serialise_set` in `tracer/algoviz_tracer/serialize.py` keys each member by the sort key of its capped Value. Two different members whose strings differ only past the 200-character cap therefore share one key and one entry, so the set shows one item where it holds two, and the count is wrong. Key each member on its uncapped identity instead (for example the member's repr for strings and numbers, or its heap id for an instance), so distinct members never collide. Keep the first-appearance order (`_set_order`) and the cap on items (`max_items`) exactly as they are. Every member still has to be converted for its ordering, as the docstring says.

## Acceptance criteria

- [ ] A pytest test with `{"a" * 250 + "x", "a" * 250 + "y"}` gives two set items in the Trace, each capped to 200 characters, and the set count is 2.
- [ ] The first-appearance order is unchanged across Steps (an existing test still passes; add one with a capped-equal pair).
- [ ] Equal members still appear once (a set cannot hold two equal members, so this is a regression check on the key scheme).
- [ ] Fixtures are regenerated only if a golden Trace changes, through the fixtures script, and the diff is shown.
- [ ] Any test that asserted the merged entry is updated, with the reason in the test comment.
- [ ] pytest and `npm test` pass.

## References

DESIGN.md §18, ticket 04 open items ("set members whose capped Values are equal share one entry (they differ only past 200 characters)"). D35 (sets keep first-appearance order). §9 string length limit (200 characters). The docstring of `_serialise_set` documents the merge as deliberate; this ticket changes that.
