// The code editor: CodeMirror 6 with Python highlighting and line numbers (DESIGN.md sections 8 and 10; ticket 08).
//
// The line marks (current line, caught and uncaught exception lines, syntax error) are real CodeMirror line
// decorations: a StateField holds them, and the Scene's marks arrive through a StateEffect. Decorations are mapped
// through edits and redrawn by CodeMirror, so they survive re-rendering and scrolling.
import { useEffect, useRef } from 'react'
import { python } from '@codemirror/lang-python'
import { StateEffect, StateField, type Text } from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView } from '@codemirror/view'
import { basicSetup } from 'codemirror'
import type { EditorMark, EditorMarkKind } from '../app/scene'

// The class names the CSS in src/index.css styles.
const MARK_CLASS: Record<EditorMarkKind, string> = {
  current: 'algoviz-current',
  caught: 'algoviz-caught',
  uncaught: 'algoviz-uncaught',
  syntax: 'algoviz-syntax',
}

const setMarks = StateEffect.define<readonly EditorMark[]>()

function buildMarks(doc: Text, marks: readonly EditorMark[]): DecorationSet {
  const ranges = []
  for (const mark of marks) {
    if (mark.line < 1 || mark.line > doc.lines) continue
    const line = doc.line(mark.line)
    ranges.push(
      Decoration.line({
        class: MARK_CLASS[mark.kind],
        attributes: mark.message ? { title: mark.message } : undefined,
      }).range(line.from),
    )
  }
  return Decoration.set(ranges, true)
}

const marksField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    let next = decorations.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (effect.is(setMarks)) next = buildMarks(transaction.state.doc, effect.value)
    }
    return next
  },
  provide: (field) => EditorView.decorations.from(field),
})

export function Editor({
  initialCode,
  marks,
  onChange,
}: {
  initialCode: string
  marks: readonly EditorMark[]
  onChange: (code: string) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    const editor = new EditorView({
      doc: initialCode,
      parent: host.current!,
      extensions: [
        basicSetup,
        python(),
        marksField,
        EditorView.contentAttributes.of({ 'aria-label': 'Python code', 'data-testid': 'editor' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChangeRef.current(update.state.doc.toString())
        }),
      ],
    })
    view.current = editor
    return () => {
      editor.destroy()
      view.current = null
    }
    // The document is owned by the editor after mount; later changes come from the user, not from props.
  }, [])

  // Keyed on the content of the marks, not their identity: a new Scene after each keystroke must not re-scroll.
  const marksKey = JSON.stringify(marks)
  useEffect(() => {
    const editor = view.current
    if (!editor) return
    const effects: StateEffect<unknown>[] = [setMarks.of(marks)]
    const current = marks.find((mark) => mark.kind !== 'syntax') ?? marks[0]
    if (current && current.line >= 1 && current.line <= editor.state.doc.lines) {
      const pos = editor.state.doc.line(current.line).from
      const visible = editor.visibleRanges.some((range) => pos >= range.from && pos <= range.to)
      if (!visible) effects.push(EditorView.scrollIntoView(pos, { y: 'center' }))
    }
    editor.dispatch({ effects })
  }, [marksKey])

  return <div ref={host} className="algoviz-editor min-w-0 rounded border border-neutral-300 dark:border-neutral-700" />
}
