"""Regenerate the golden Trace fixtures (DESIGN.md section 13; ticket 05).

Every fixtures/programs/<name>.py is run through algoviz_tracer.run and its Trace is written to
fixtures/traces/<name>.json. JSON files whose program no longer exists are deleted. Fixtures are
generated, never edited by hand.

A program may lower limits with a first-line comment:
    # fixture-limits: max_steps=50
Keys must be Limits fields; values are integers.

Stdlib only. Run with the tracer's interpreter, from anywhere:
    python tracer/scripts/make_fixtures.py
"""

import dataclasses
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "tracer"))  # the algoviz_tracer package lives next to this scripts/ folder

from algoviz_tracer import run  # noqa: E402
from algoviz_tracer.limits import Limits  # noqa: E402

PROGRAMS = REPO / "fixtures" / "programs"
TRACES = REPO / "fixtures" / "traces"
LIMITS_PREFIX = "# fixture-limits:"


def limits_for(code):
    """The Limits for one program: the defaults, with any overrides from its first-line comment."""
    first_line = code.split("\n", 1)[0].strip()
    if not first_line.startswith(LIMITS_PREFIX):
        return Limits()
    fields = {f.name for f in dataclasses.fields(Limits)}
    overrides = {}
    for part in first_line[len(LIMITS_PREFIX):].split(","):
        key, sep, value = part.strip().partition("=")
        if not sep or key not in fields:
            raise SystemExit(f"bad fixture-limits entry {part.strip()!r}: keys are {sorted(fields)}")
        try:
            overrides[key] = int(value)
        except ValueError:
            raise SystemExit(f"bad fixture-limits value {value.strip()!r} for {key}: expected an integer")
    return dataclasses.replace(Limits(), **overrides)


def render(trace):
    return json.dumps(trace, indent=1, sort_keys=True, ensure_ascii=False) + "\n"


def main():
    TRACES.mkdir(parents=True, exist_ok=True)
    programs = sorted(PROGRAMS.glob("*.py"))
    names = {path.stem for path in programs}
    for path in programs:
        code = path.read_text(encoding="utf-8")
        trace = run(code, limits_for(code))
        out = TRACES / f"{path.stem}.json"
        with open(out, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(render(trace))
        print(f"wrote {out.relative_to(REPO)} ({out.stat().st_size} bytes, status {trace['status']})")
    for stale in sorted(TRACES.glob("*.json")):
        if stale.stem not in names:
            stale.unlink()
            print(f"deleted {stale.relative_to(REPO)} (no program)")


if __name__ == "__main__":
    main()
