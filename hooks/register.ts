import type { PromptBox, PromptDecoration, PromptEditInput, Register } from 'claude-code'

import { nextWordEnd, snapToPills, splice } from './text'

// The keys whose shifted form extends a selection. Shift+Up/Down never reach
// the editor as an edit (they are the effort keys), so a selection is one line.
const EXTENDS = new Set(['left', 'right', 'home', 'end'])

/** The selection's look: the theme's own selection color, as a mouse drag paints it. */
function painted(r: PromptBox & { decorations?: PromptDecoration[] }, a: number, b: number) {
  const mark: PromptDecoration = { start: Math.min(a, b), end: Math.max(a, b), backgroundColor: 'selectionBg' }
  return { ...r, decorations: [...(r.decorations ?? []), mark] }
}

function isMove(e: PromptEditInput) {
  return e.inputText === '' && e.start === e.end
}

function isDeletion(e: PromptEditInput) {
  return e.inputText === '' && e.end > e.start
}

export const register: Register = on => {
  // Where the selection started, as an offset into the draft; null for none.
  // Module state on purpose: a reload or a new session starts with no selection.
  let anchor: number | null = null

  on('prompt.edit', async ($, e, next) => {
    const k = e.key

    // Shift+arrow, Shift+Home/End, Ctrl+Shift+arrow: let the editor move the
    // caret, and keep (or drop) the anchor behind it. A folded burst of keys
    // comes without `key`; that drops the selection rather than guess.
    if (isMove(e) && k?.shift === true && EXTENDS.has(k.key)) {
      const from = anchor ?? e.cursor
      const r = await next(e)
      anchor = r.cursor === from ? null : from
      return anchor === null ? r : painted(r, anchor, r.cursor)
    }

    const live = anchor !== null && anchor !== e.cursor && anchor <= e.text.length ? anchor : null
    anchor = null

    if (live !== null) {
      const [s, t] = snapToPills(e.text, Math.min(live, e.cursor), Math.max(live, e.cursor))

      // Any delete takes the selection; Shift+Delete is cut, as on Windows.
      if (isDeletion(e)) {
        if (k?.key === 'delete' && k.shift === true) {
          await $.ui.copy({ text: e.text.slice(s, t) })
        }
        return splice(e.text, s, t, '')
      }

      // Typing or pasting replaces it.
      if (e.inputText !== '') {
        return splice(e.text, s, t, e.inputText)
      }

      // A plain Left or Right collapses it to that side, as a textarea does.
      if (k !== undefined && k.ctrl !== true && k.meta !== true && (k.key === 'left' || k.key === 'right')) {
        return { text: e.text, cursor: k.key === 'left' ? s : t }
      }

      return next(e)
    }

    // Ctrl+Delete: the editor deletes one character; take the next word instead.
    if (k?.key === 'delete' && k.ctrl === true && k.meta !== true && isDeletion(e) && e.start === e.cursor) {
      const [s, t] = snapToPills(e.text, e.cursor, nextWordEnd(e.text, e.cursor))
      return splice(e.text, s, t, '')
    }

    return next(e)
  })

  // The draft changed some other way (history, a clear, a submit, a fill):
  // the anchor no longer points at anything.
  on('prompt.change', ($, e, next) => {
    anchor = null
    return next(e)
  })
}
