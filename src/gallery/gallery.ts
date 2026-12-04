// The gallery of ready-made example programs (DESIGN.md section 14; ticket 27). The programs are the same files the
// fixtures script reads (fixtures/programs/gallery_*.py), so the menu and the golden Traces cannot drift apart.
// Each program's first line is its menu entry: `# gallery: <number> | <title> | <topic> | <group>` (group: ticket 59).

export interface Example {
  readonly id: string // the file name without ".py", e.g. gallery_two_sum_ii
  readonly order: number // the number in DESIGN.md section 14
  readonly title: string
  readonly topic: string
  readonly group: string // the menu heading the example is listed under (ticket 59; one of GROUPS)
  readonly code: string
}

// The menu headings, in menu order (ticket 59).
export const GROUPS = [
  'Arrays & strings',
  'Stacks & queues',
  'Linked lists',
  'Trees',
  'Graphs',
  'Heaps & sorting',
  'DP & grids',
  'Recursion',
] as const

const HEADER = /^# gallery: (\d+) \| (.+?) \| (.+?) \| (.+)$/

const PROGRAMS = import.meta.glob<string>('../../fixtures/programs/gallery_*.py', {
  query: '?raw',
  import: 'default',
  eager: true,
})

// The entry for one program, or null when its first line is not a gallery header.
export function parseExample(id: string, code: string): Example | null {
  const match = HEADER.exec(code.split('\n', 1)[0].trimEnd())
  if (!match) return null
  return { id, order: Number(match[1]), title: match[2], topic: match[3], group: match[4], code }
}

export function programId(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1).replace(/\.py$/, '')
}

// Every example, in DESIGN.md section 14 order (programs with the same number are ordered by id).
export const EXAMPLES: readonly Example[] = Object.entries(PROGRAMS)
  .map(([path, code]) => parseExample(programId(path), code))
  .filter((example): example is Example => example !== null)
  .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))

export function exampleById(id: string): Example | undefined {
  return EXAMPLES.find((example) => example.id === id)
}

// The menu text for one example: its title and topic.
export function exampleLabel(example: Example): string {
  return `${example.title} (${example.topic})`
}

// The example the editor's code is, if any: the one whose text it is exactly (ticket 59). The Examples box shows its
// name, or "Your code" when there is none (the starting code, an edited example, pasted code).
export function exampleForCode(code: string): Example | undefined {
  return EXAMPLES.find((example) => example.code === code)
}

// The menu: the examples under their group headings, groups in GROUPS order and examples in section 14 order.
export function exampleGroups(): { group: string; examples: Example[] }[] {
  return GROUPS.map((group) => ({ group, examples: EXAMPLES.filter((example) => example.group === group) })).filter(
    (entry) => entry.examples.length > 0,
  )
}
