// The editor's dark theme and syntax colours (ticket 58, D79). The page is dark only, so CodeMirror is themed dark
// directly instead of being painted light and inverted.
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'

const theme = EditorView.theme(
  {
    '&': { backgroundColor: 'transparent', color: '#e4e4e7' },
    '.cm-content': { caretColor: '#38bdf8', padding: '10px 0' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#38bdf8', borderLeftWidth: '2px' },
    '&.cm-focused': { outline: 'none' },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection': {
      backgroundColor: 'rgb(56 189 248 / 0.22)',
    },
    '.cm-gutters': { backgroundColor: 'transparent', color: '#52525b', border: 'none', cursor: 'pointer' },
    '.cm-lineNumbers .cm-gutterElement': { padding: '0 12px 0 14px', minWidth: '40px' },
    '.cm-lineNumbers .cm-gutterElement:hover': { color: '#38bdf8' },
    '.cm-activeLine': { backgroundColor: 'rgb(255 255 255 / 0.025)' },
    '.cm-activeLineGutter': { backgroundColor: 'transparent', color: '#a1a1aa' },
    '.cm-foldGutter .cm-gutterElement': { color: '#3f3f46' },
    '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': { backgroundColor: 'rgb(56 189 248 / 0.18)', outline: 'none' },
    '.cm-selectionMatch': { backgroundColor: 'rgb(255 255 255 / 0.07)' },
    '.cm-searchMatch': { backgroundColor: 'rgb(251 191 36 / 0.25)' },
    '.cm-tooltip': { backgroundColor: '#1a1a1e', border: '1px solid #27272a', color: '#e4e4e7' },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: 'rgb(56 189 248 / 0.2)', color: '#f4f4f5' },
    '.cm-panels': { backgroundColor: '#111114', color: '#e4e4e7' },
    '.cm-foldPlaceholder': { backgroundColor: '#27272a', border: 'none', color: '#a1a1aa' },
  },
  { dark: true },
)

const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword], color: '#c084fc' },
  { tag: [t.bool, t.null, t.self], color: '#f472b6' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#60a5fa' },
  { tag: t.definition(t.function(t.variableName)), color: '#60a5fa' },
  { tag: [t.className, t.definition(t.className)], color: '#fcd34d' },
  { tag: [t.number], color: '#fb923c' },
  { tag: [t.string, t.special(t.string)], color: '#86efac' },
  { tag: [t.comment, t.lineComment], color: '#71717a', fontStyle: 'italic' },
  { tag: [t.propertyName], color: '#e4e4e7' },
  { tag: [t.operator, t.punctuation, t.bracket], color: '#a1a1aa' },
  { tag: [t.variableName], color: '#e4e4e7' },
  { tag: t.standard(t.variableName), color: '#22d3ee' },
  { tag: t.invalid, color: '#f87171' },
])

export const editorTheme = [theme, syntaxHighlighting(highlight)]
