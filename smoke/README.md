# Smoke: markdown in chat bubbles

Two checks, no live desk needed:

```sh
bun run test                  # node --test smoke/markdown.test.mjs
bun x vite --port 5199        # terminal 1
node smoke/shot.mjs           # terminal 2 -> smoke/markdown-smoke.png
```

`markdown.test.mjs` pins the renderer's output: CommonMark emphasis, blocks,
links/images, escapes, and that raw HTML never survives escaping.

`markdown.html` mounts the real `Thread` with a stubbed desk and four
markdown-heavy replies. It is dev-only: nothing here is imported by `src/` or
the build. `shot.mjs` drives headless Chrome over CDP because headless Chrome
on Windows will not lay out narrower than ~500px; the viewport is emulated at
390×900 (3x) and the transcript is captured whole. The probe it prints includes
`overflow: true` if any bubble escapes the viewport, the rendered size of each
image, and the computed monospace stack.

The syntax is the global one — `*italic*`, `_italic_`, `**bold**`, `__bold__`,
`~~strike~~`, `\`code\``, fenced code, headings, lists, quotes, rules, links and
markdown images. Underline is **not** supported: no global markdown dialect has
a marker for it (and `_text_` is italic, as in WhatsApp, GitHub and Telegram).
