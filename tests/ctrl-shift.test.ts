import { describe, expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type {
  ClientKeyEvent,
  On,
  PromptChangeInput,
  PromptChangeResult,
  PromptEditInput,
  PromptEditResult,
} from 'claude-code'

import { nextWordEnd } from '../hooks/text'

type TestOn = On

// The kit raises the editor's own events on `$.prompt` (they run), but its
// types list only the calls a plugin makes, so the two used here are named.
type EditorEvents = {
  edit: (e: PromptEditInput) => Promise<PromptEditResult>
  change: (e: PromptChangeInput) => Promise<PromptChangeResult>
}
type TestEngine = Engine
const editorOf = ($: TestEngine) => $.prompt as unknown as EditorEvents

const COMPOSER = { kind: 'composer' } as const

// Nothing sits beneath the plugin in a test: this hook stands for the editor,
// answering what core answers, the draft with the splice applied.
function editor(on: TestOn) {
  on('prompt.edit', (_, e) => ({
    text: e.text.slice(0, e.start) + e.inputText + e.text.slice(e.end),
    cursor: e.start + e.inputText.length,
  }))
}

type Edit = Omit<PromptEditInput, 'origin'>

function edit($: TestEngine, x: Edit) {
  return editorOf($).edit({ origin: COMPOSER, ...x })
}

/** The editor's own move: the caret lands on `to`, nothing spliced. */
function move($: TestEngine, text: string, cursor: number, to: number, key?: ClientKeyEvent) {
  return edit($, { key, text, cursor, start: to, end: to, inputText: '' })
}

const SHIFT_RIGHT: ClientKeyEvent = { key: 'right', shift: true }
const CTRL_SHIFT_LEFT: ClientKeyEvent = { key: 'left', ctrl: true, shift: true }
const CTRL_DELETE: ClientKeyEvent = { key: 'delete', ctrl: true }

describe('Ctrl+Delete', () => {
  test('takes the next word, not one character', async ($, on) => {
    editor(on)
    // The editor's own answer for Ctrl+Delete: one character forward.
    const r = await edit($, { key: CTRL_DELETE, text: 'git commit --amend', cursor: 4, start: 4, end: 5, inputText: '' })
    expect(r).toEqual({ text: 'git  --amend', cursor: 4 })
  })

  test('takes the blanks before the word too', async ($, on) => {
    editor(on)
    const r = await edit($, { key: CTRL_DELETE, text: 'foo   bar baz', cursor: 3, start: 3, end: 4, inputText: '' })
    expect(r).toEqual({ text: 'foo baz', cursor: 3 })
  })

  test('joins the next line one key at a time', async ($, on) => {
    editor(on)
    const r = await edit($, { key: CTRL_DELETE, text: 'ab\ncd', cursor: 2, start: 2, end: 3, inputText: '' })
    expect(r).toEqual({ text: 'abcd', cursor: 2 })
  })

  test('takes a paste placeholder whole', async ($, on) => {
    editor(on)
    const text = 'see [Pasted text #1 +3 lines] ok'
    const r = await edit($, { key: CTRL_DELETE, text, cursor: 4, start: 4, end: 5, inputText: '' })
    expect(r).toEqual({ text: 'see  ok', cursor: 4 })
  })

  test('plain Delete is left to the editor', async ($, on) => {
    editor(on)
    const r = await edit($, { key: { key: 'delete' }, text: 'abc', cursor: 0, start: 0, end: 1, inputText: '' })
    expect(r).toEqual({ text: 'bc', cursor: 0 })
  })
})

describe('selection', () => {
  test('Shift+Right selects and paints with the theme selection color', async ($, on) => {
    editor(on)
    const text = 'hello world'
    const one = await move($, text, 0, 1, SHIFT_RIGHT)
    expect(one.decorations).toEqual([{ start: 0, end: 1, backgroundColor: 'selectionBg' }])
    const two = await move($, text, 1, 2, SHIFT_RIGHT)
    expect(two.decorations).toEqual([{ start: 0, end: 2, backgroundColor: 'selectionBg' }])
  })

  test('typing replaces the selection', async ($, on) => {
    editor(on)
    const text = 'hello world'
    await move($, text, 0, 1, SHIFT_RIGHT)
    await move($, text, 1, 5, { key: 'end', shift: true })
    const r = await edit($, { key: { key: 'J' }, text, cursor: 5, start: 5, end: 5, inputText: 'J' })
    expect(r).toEqual({ text: 'J world', cursor: 1 })
  })

  test('Backspace removes a word selected with Ctrl+Shift+Left', async ($, on) => {
    editor(on)
    const text = 'hello world'
    await move($, text, 11, 6, CTRL_SHIFT_LEFT)
    const r = await edit($, { key: { key: 'backspace' }, text, cursor: 6, start: 5, end: 6, inputText: '' })
    expect(r).toEqual({ text: 'hello ', cursor: 6 })
  })

  test('a paste replaces the selection', async ($, on) => {
    editor(on)
    const text = 'hello world'
    await move($, text, 11, 6, CTRL_SHIFT_LEFT)
    const r = await edit($, { text, cursor: 6, start: 6, end: 6, inputText: 'there' })
    expect(r).toEqual({ text: 'hello there', cursor: 11 })
  })

  test('Shift+Delete cuts to the clipboard', async ($, on) => {
    editor(on)
    const copied: string[] = []
    on('ui.copy', (_, e) => {
      copied.push(e.text)
      return { value: { isCopied: true } }
    })
    const text = 'hello world'
    await move($, text, 11, 6, CTRL_SHIFT_LEFT)
    const r = await edit($, { key: { key: 'delete', shift: true }, text, cursor: 6, start: 6, end: 7, inputText: '' })
    expect(r).toEqual({ text: 'hello ', cursor: 6 })
    expect(copied).toEqual(['world'])
  })

  test('plain Left collapses to the start, Right to the end', async ($, on) => {
    editor(on)
    const text = 'hello world'
    await move($, text, 2, 5, { key: 'end', shift: true })
    expect(await move($, text, 5, 4, { key: 'left' })).toEqual({ text, cursor: 2 })
    await move($, text, 2, 5, { key: 'end', shift: true })
    expect(await move($, text, 5, 6, { key: 'right' })).toEqual({ text, cursor: 5 })
  })

  test('shrinking back to the anchor drops the selection', async ($, on) => {
    editor(on)
    const text = 'hello'
    await move($, text, 0, 1, SHIFT_RIGHT)
    const back = await move($, text, 1, 0, { key: 'left', shift: true })
    expect(back.decorations).toBeUndefined()
    const r = await edit($, { key: { key: 'x' }, text, cursor: 0, start: 0, end: 0, inputText: 'x' })
    expect(r).toEqual({ text: 'xhello', cursor: 1 })
  })

  test('a draft changed elsewhere drops the selection', async ($, on) => {
    editor(on)
    on('prompt.change', (_, e) => ({ text: e.text }))
    await move($, 'hello world', 0, 5, { key: 'end', shift: true })
    await editorOf($).change({ text: 'other', cursor: 5, origin: { kind: 'history' } })
    const r = await edit($, { key: { key: '!' }, text: 'other', cursor: 5, start: 5, end: 5, inputText: '!' })
    expect(r).toEqual({ text: 'other!', cursor: 6 })
  })

  test('a folded burst of keys drops the selection rather than guess', async ($, on) => {
    editor(on)
    const text = 'hello world'
    await move($, text, 0, 3, SHIFT_RIGHT)
    const r = await move($, text, 3, 6)
    expect(r).toEqual({ text, cursor: 6 })
  })
})

describe('nextWordEnd', () => {
  test('stops where a run of one kind ends', () => {
    expect(nextWordEnd('foo.bar', 0)).toBe(3)
    expect(nextWordEnd('foo.bar', 3)).toBe(4)
    expect(nextWordEnd('  \n', 0)).toBe(2)
    expect(nextWordEnd('abc', 3)).toBe(3)
    expect(nextWordEnd('héllo wörld', 0)).toBe(5)
  })
})
