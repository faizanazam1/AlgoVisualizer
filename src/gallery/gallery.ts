// The gallery of ready-made example programs (DESIGN.md section 14; ticket 27). The programs are the same files the
// fixtures script reads (fixtures/programs/gallery_*.py), so the menu and the golden Traces cannot drift apart.
// Each program's first line is its menu entry: `# gallery: <number> | <title> | <topic>`.

export interface Example {
  readonly id: string // the file name without ".py", e.g. gallery_two_sum_ii
  readonly order: number // the number in DESIGN.md section 14
  readonly title: string
  readonly topic: string
  readonly code: string
}

const HEADER = /^# gallery: (\d+) \| (.+?) \| (.+)$/

const PROGRAMS = import.meta.glob<string>('../../fixtures/programs/gallery_*.py', {
  query: '?raw',
  import: 'default',
  eager: true,
})

// The entry for one program, or null when its first line is not a gallery header.
export function parseExample(id: string, code: string): Example | null {
  const match = HEADER.exec(code.split('\n', 1)[0].trimEnd())
  if (!match) return null
  return { id, order: Number(match[1]), title: match[2], topic: match[3], code }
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
