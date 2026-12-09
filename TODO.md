# TODO

## `?message=` / `?text=` composer prefill

**Status:** implemented (option 1, prefill-only) — `src/agni/prefill.ts`. `?text=`
is kept as the wa.me-style alias.

The Crisp build read `?message=` (alias `?text=`) from the URL and prefilled the
composer, then re-applied it on `chat:opened` because Crisp wiped the field. It
never sent. The Agni port has no equivalent: Agni exposes only
`$agni.push(['message', text])`, which **sends immediately**, so the "prefill
without sending" behaviour is built locally instead.

### How it works now

- `src/agni/prefill.ts` reads the param once at module load, normalises CRLF,
  trims and caps at 2000 chars.
- `App` passes it as `initialDraft`; `Composer` seeds `useState` from it, so the
  draft survives re-renders, the session boot and `retry()`.
- Nothing is sent. The visitor presses send.
- The composer is hidden until the session is admitted; a `hidden` effect
  re-measures the textarea so a prefilled draft is at full height the moment it
  appears (a hidden textarea reports `scrollHeight` 0).
- The URL is left untouched: a reload re-prefills, same as `wa.me`.

### Open questions

- Does the APK actually construct that URL today? If nothing passes
  `?message=`, this stays dead code and can be closed permanently.
- If it does: is the value context the visitor chose (e.g.
  `Halo, saya mau tanya pesanan #12345`) or a system note that must be delivered
  without confirmation?

### Options (kept for reference; option 1 shipped)

1. **Prefill only (parity with Crisp).** Read the param at boot, seed the
   Composer's React state, keep focus off the field. Visitor presses send.
   ~10 lines, no API change. **Recommended default.**
2. **Auto-send** via `$agni.push(['message', text])`. One line and matches
   Agni's documented verb, but a message lands in the desk the moment the APK
   opens the chat — before the visitor has read the intro.
3. **Hybrid.** Prefill by default, auto-send only when the URL also carries
   `&send=1`. Use when the text is a system note rather than something the
   visitor typed.

### Implementation notes (as shipped)

- Seed from React state, not `textarea.value`: the composer stays mounted while
  the session boots, so a direct DOM write is lost on re-render.
- Decode `%0A` newlines into the draft; cap the length so a hostile URL cannot
  stall the textarea's auto-grow.
- Read the param once at boot and keep it across `retry()` — the draft should
  survive a failed session.
- The composer is hidden until the session is admitted; the prefill should be
  visible the moment it appears, not before.
