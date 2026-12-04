// The code editor: CodeMirror 6 with Python highlighting and line numbers (DESIGN.md sections 8 and 10; ticket 08).
//
// Line marks (current line, caught and uncaught exception lines, syntax error) are CSS classes on the rendered
// .cm-line elements. They are painted after every editor update, so they follow scrolling and re-renders. This
// avoids importing @codemirror/view and @codemirror/state directly, which are not dependencies of this project.
import { useEffect, useRef } from 'react'
import { python } from '@codemirror/lang-python'
import { EditorView, basicSetup } from 'codemirror'
import type { EditorMark, EditorMarkKind } from '../app/scene'

const MARK_CLASS: Record<EditorMarkKind, string> = {
  current: 'algoviz-current',
  caught: 'algoviz-caught',
  uncaught: 'algoviz-uncaught',
  syntax: 'algoviz-syntax',
}
const ALL_MARK_CLASSES = Object.values(MARK_CLASS)

function paint(view: EditorView, marks: readonly EditorMark[]): void {
  for (const el of view.contentDOM.querySelectorAll<HTMLElement>('.cm-line')) {
    el.classList.remove(...ALL_MARK_CLASSES)
    el.removeAttribute('title')
  }
  for (const mark of marks) {
    if (mark.line < 1 || mark.line > view.state.doc.lines) continue
    const pos = view.state.doc.line(mark.line).from
    if (!view.visibleRanges.some((range) => pos >= range.from && pos <= range.to)) continue
    const { node } = view.domAtPos(pos)
    const base = node instanceof HTMLElement ? node : node.parentElement
    const el = base?.closest<HTMLElement>('.cm-line')
    if (!el) continue
    el.classList.add(MARK_CLASS[mark.kind])
    if (mark.message) el.title = mark.message
  }
}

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
  const marksRef = useRef<readonly EditorMark[]>(marks)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    const editor = new EditorView({
      doc: initialCode,
      parent: host.current!,
      extensions: [
        basicSetup,
        python(),
        EditorView.contentAttributes.of({ 'aria-label': 'Python code', 'data-testid': 'editor' }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChangeRef.current(update.state.doc.toString())
          paint(update.view, marksRef.current)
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
    marksRef.current = marks
    const editor = view.current
    if (!editor) return
    const current = marks.find((mark) => mark.kind !== 'syntax') ?? marks[0]
    if (current && current.line >= 1 && current.line <= editor.state.doc.lines) {
      const pos = editor.state.doc.line(current.line).from
      const visible = editor.visibleRanges.some((range) => pos >= range.from && pos <= range.to)
      if (!visible) {
        // Scrolling re-renders the lines; the update listener paints the marks.
        editor.dispatch({ effects: EditorView.scrollIntoView(pos, { y: 'center' }) })
        return
      }
    }
    paint(editor, marks)
  }, [marksKey])

  return <div ref={host} className="algoviz-editor min-w-0 rounded border border-neutral-300 dark:border-neutral-700" />
}
