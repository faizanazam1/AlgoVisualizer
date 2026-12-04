// The code editor: CodeMirror 6 with Python highlighting and line numbers (DESIGN.md sections 8 and 10; ticket 08).
//
// The line marks (current line, caught and uncaught exception lines, syntax error) are real CodeMirror line
// decorations: a StateField holds them, and the Scene's marks arrive through a StateEffect. Decorations are mapped
// through edits and redrawn by CodeMirror, so they survive re-rendering and scrolling.
import { useEffect, useRef } from 'react'
import { python } from '@codemirror/lang-python'
import { StateEffect, StateField, type Text } from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView, MatchDecorator, ViewPlugin, type ViewUpdate } from '@codemirror/view'
import { basicSetup } from 'codemirror'
import type { EditorMark, EditorMarkKind } from '../app/scene'
import { editorTheme } from './editorTheme'

// The class names the CSS in src/index.css styles.
const MARK_CLASS: Record<EditorMarkKind, string> = {
  current: 'algoviz-current',
  caught: 'algoviz-caught',
  uncaught: 'algoviz-uncaught',
  syntax: 'algoviz-syntax',
}

const setMarks = StateEffect.define<readonly EditorMark[]>()

// Unfilled Call stub arguments (ticket 10). The placeholder token is highlighted wherever it appears; Run stays
// disabled while any remains (DESIGN.md section 8).
const placeholderMatcher = new MatchDecorator({
  regexp: /___/g,
  decoration: Decoration.mark({ class: 'algoviz-placeholder' }),
})
const placeholders = ViewPlugin.define(
  (view) => ({
    decorations: placeholderMatcher.createDeco(view),
    update(update: ViewUpdate) {
      this.decorations = placeholderMatcher.updateDeco(update, this.decorations)
    },
  }),
  { decorations: (plugin) => plugin.decorations },
)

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
  replacement,
  onChange,
  onLineClick,
}: {
  initialCode: string
  marks: readonly EditorMark[]
  // Code the app put into the editor (the Call stub). Applied once per new replacement; typing never uses it.
  replacement: { code: string; seq: number } | null
  onChange: (code: string) => void
  // A click on a line number in the gutter (ticket 24: play to that line).
  onLineClick: (line: number) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const onLineClickRef = useRef(onLineClick)
  onLineClickRef.current = onLineClick

  useEffect(() => {
    const editor = new EditorView({
      doc: initialCode,
      parent: host.current!,
      extensions: [
        basicSetup,
        python(),
        editorTheme,
        marksField,
        placeholders,
        EditorView.contentAttributes.of({ 'aria-label': 'Python code', 'data-testid': 'editor' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChangeRef.current(update.state.doc.toString())
        }),
      ],
    })
    view.current = editor
    // A press on a line number plays to that line (ticket 24). CodeMirror consumes gutter presses itself, so this
    // listener runs in the capture phase, on the host, before CodeMirror sees the event.
    const pressGutter = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('.cm-gutters')) return
      const block = editor.lineBlockAtHeight(event.clientY - editor.documentTop)
      onLineClickRef.current(editor.state.doc.lineAt(block.from).number)
    }
    const container = host.current!
    container.addEventListener('mousedown', pressGutter, true)
    return () => {
      container.removeEventListener('mousedown', pressGutter, true)
      editor.destroy()
      view.current = null
    }
    // The document is owned by the editor after mount; later changes come from the user, not from props.
  }, [])

  // Keyed on the replacement's sequence number, so a replacement is applied once and typing is never overwritten.
  const replacementSeq = replacement?.seq
  useEffect(() => {
    const editor = view.current
    if (!editor || !replacement) return
    if (editor.state.doc.toString() === replacement.code) return
    // The Call stub is appended at the end, so bring the end into view.
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: replacement.code },
      effects: EditorView.scrollIntoView(replacement.code.length, { y: 'end' }),
    })
    // Keyed on the sequence number: the same replacement is never applied twice.
  }, [replacementSeq])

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

  return <div ref={host} className="algoviz-editor min-w-0" />
}
