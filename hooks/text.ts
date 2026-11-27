// Pure text helpers: no `$`, so the tests can hold them directly.

const WORD = /[\p{L}\p{N}\p{M}_]/u
const BLANK = /[ \t]/

// The prompt's own placeholders: a paste, a truncated paste, an image.
// Cutting one in half orphans what it stands for, so a delete takes it whole.
const PILL = /\[(?:Pasted text|\.\.\.Truncated text|Image) #\d+[^\]\n]*\]/g

type Kind = 'blank' | 'word' | 'punct' | 'newline'

function kindAt(text: string, i: number): Kind {
  const ch = String.fromCodePoint(text.codePointAt(i) ?? 0)
  if (ch === '\n') return 'newline'
  if (BLANK.test(ch)) return 'blank'
  if (WORD.test(ch)) return 'word'
  return 'punct'
}

function step(text: string, i: number): number {
  const cp = text.codePointAt(i) ?? 0
  return i + (cp > 0xffff ? 2 : 1)
}

/**
 * Where a forward word-delete from `i` stops, mirroring what Ctrl+Backspace
 * takes going back: the blanks first, then one run of word characters (or of
 * punctuation). A newline is its own stop, so lines join one key at a time.
 */
export function nextWordEnd(text: string, i: number): number {
  if (i >= text.length) return i
  if (kindAt(text, i) === 'newline') return i + 1

  let j = i
  while (j < text.length && kindAt(text, j) === 'blank') j = step(text, j)
  if (j >= text.length || kindAt(text, j) === 'newline') return j

  const run = kindAt(text, j)
  while (j < text.length && kindAt(text, j) === run) j = step(text, j)
  return j
}

/** Widens `[start, end)` so it never cuts a placeholder in half. */
export function snapToPills(text: string, start: number, end: number): [number, number] {
  let s = start
  let t = end
  for (const m of text.matchAll(PILL)) {
    const a = m.index ?? 0
    const b = a + m[0].length
    if (a < t && b > s) {
      s = Math.min(s, a)
      t = Math.max(t, b)
    }
  }
  return [s, t]
}

/** `text` with `[start, end)` replaced by `insert`, and the caret after it. */
export function splice(text: string, start: number, end: number, insert: string) {
  return { text: text.slice(0, start) + insert + text.slice(end), cursor: start + insert.length }
}
