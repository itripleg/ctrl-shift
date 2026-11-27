# ctrl-shift

Text-box editing keys for the Claude Code prompt.

Claude Code's prompt has Ctrl+Backspace but not Ctrl+Delete, and no way to select
text from the keyboard. This mod adds both. Nothing to configure.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install ctrl-shift --marketplace itripleg/ctrl-shift
```

Answer `y` to add the marketplace, then press Enter on the user scope (every session).
The keys work right away; no restart.

From a shell:

```
claude plugin install ctrl-shift --marketplace itripleg/ctrl-shift
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then
Plugins, Add marketplace with `itripleg/ctrl-shift`, then Add plugin.

## Keys

| Key | What it does |
| --- | --- |
| Ctrl+Delete | Deletes the next word, the mirror of Ctrl+Backspace |
| Shift+Left / Shift+Right | Selects by character |
| Ctrl+Shift+Left / Ctrl+Shift+Right | Selects by word |
| Shift+Home / Shift+End | Selects to the start or end of the line |
| Typing or pasting | Replaces the selection |
| Backspace / Delete | Removes the selection |
| Shift+Delete | Cuts the selection to the clipboard |
| Left / Right | Drops the selection at that end |

The selection is painted in your theme's `selectionBg`, the same color as a mouse
selection. Neither a word delete nor a selection splits a `[Pasted text #1 ...]` or
`[Image #1]` placeholder: it takes the whole thing.

Tested in Windows Terminal on Windows 11, Claude Code 2.1.332.

## What it can't do

Each of these needs a change in Claude Code itself:

- **Select across lines.** Shift+Up and Shift+Down are the effort keys, and the editor
  ignores shifted Up/Down, so a mod never sees them. A selection stays on one line.
- **Copy without cutting.** No copy key reaches the editor: Ctrl+Insert isn't handled,
  and Ctrl+Shift+C clears the prompt (anthropics/claude-code#59408). Cut with
  Shift+Delete, then paste it back.
- **Ctrl+Y after Ctrl+Delete.** Mods can't write to the prompt's kill ring, so a word
  taken by Ctrl+Delete doesn't come back with Ctrl+Y the way Ctrl+Backspace's does.
- **Hold a key down while selecting.** When keys arrive faster than the editor reads
  them, it folds them into one edit and doesn't say which key it was. The mod drops
  the selection rather than guess.
- **Undo past a mod edit.** Claude Code applies its own edit before the mod's
  (anthropics/claude-code#99863), and its undo history keeps only the newest change in
  a quick burst. So after Ctrl+Delete on `thisIsAtest`, Ctrl+_ gives `hisIsAtest`
  (Claude Code's own one-character delete), and the next Ctrl+_ goes back to the last
  state saved while typing, `thisIsAtes`. The draft as it stood before the key is never
  saved. Typing over a selection has the same problem.
- **Skip a frame.** For the same reason, the editor draws its own edit a frame before
  the mod's, so on Ctrl+Delete one character vanishes just before the rest of the word
  does.

The upstream requests: anthropics/claude-code#97985 (selection, cut and paste in the
prompt) and anthropics/claude-code#80285 / anthropics/claude-code#81619 (Ctrl+Delete).

## How it works

One `prompt.edit` hook in [`hooks/register.ts`](hooks/register.ts). Each edit in the
prompt arrives with the key that made it. The hook keeps a selection anchor behind
shifted moves, paints the range, and rewrites the edit when a selection is live or the
key is Ctrl+Delete. Every other edit passes through untouched, and a hook that fails is
skipped, so the worst case is Claude Code's own behavior.

```
claude plugin test .
```

runs the tests. Claude Code's mod API is early access and moves between releases.

## License

MIT
