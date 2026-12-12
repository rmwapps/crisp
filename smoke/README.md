# Smoke: markdown in chat bubbles

`markdown.html` mounts the real `Thread` with a stubbed desk and four
markdown-heavy replies, so bubble rendering can be checked without a live
conversation. It is dev-only: nothing here is imported by `src/` or the build.

```sh
bun x vite --port 5199        # terminal 1
node smoke/shot.mjs           # terminal 2 -> smoke/markdown-smoke.png
```

`shot.mjs` drives headless Chrome over CDP because headless Chrome on Windows
will not lay out narrower than ~500px; the viewport is emulated at 390×1250
(3x) instead. It also prints the measured bubble/image boxes and fails loudly by
showing `overflow: true` if any bubble escapes the viewport.

What the fixture covers: `**bold**`, `_italic_`, `++underline++`, `~~strike~~`, `inline code`,
`[links](https://…)`, bare URLs, fenced code, and markdown images from both a
remote host and a local file.
