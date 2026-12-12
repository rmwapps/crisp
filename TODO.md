# TODO

## Quick replies

**Status:** implemented — `src/components/QuickReplies.tsx`, copy in
`src/agni/config.ts` (`QUICK_REPLIES`), transactions endpoint in `middleware.ts`.

Three chips above the composer, shown until the visitor types something:

| chip | fills the draft with |
| --- | --- |
| `Stok belum masuk` | "Mohon bantu isi, stok saya belum masuk." + a 12s non-blocking notice that top-ups usually land in 5–10 minutes, and the visitor's last 5 deposits (`/api/reseller/deposits`). Picking one replaces the draft with heading, jumlah, tanggal, status |
| `Cek transaksi` | opens the visitor's last 5 transactions (`/api/reseller/transactions`), the picked one becomes a message with kode, produk, nomor, tanggal. Falls back to `Bantu cek transaksi` → "Mohon bantu cek transaksi saya" when decryption failed and there is no code to look up |
| `Transaksi dibatasi` | "Mohon bantu kendala transaksi dibatasi, ID saya adalah: <kode>" |

**None of them send.** A tap only writes into the draft, same contract as
`?message=` — the visitor reviews (their code, the transaction they picked) and
presses send. The stock notice therefore has time to be read instead of turning
into a ticket. Flip this later if you want the chips to send straight away; it
is one `onSend(text)` call in `QuickReplies`.

`GET /api/reseller/transactions?limit=5` reuses the profile's guard (own signed
token → code from the token, bearer key stays server-side). Upstream is
`/reseller/<kode>/transaksi?limit=n`, the limit clamped to 5, no cache, and only
`kode`, `kode_produk`, `tgl_entri`, `tujuan` survive the whitelist.

`GET /api/reseller/deposits?limit=5` is the same guard, upstream
`/reseller/<kode>/deposit?limit=n` (singular upstream, plural on our side), and
only `jumlah`, `status`, `status_label`, `waktu`, `tgl_status` survive — the raw
row also carries `kode_reseller`, which is not forwarded. A deposit with neither
`waktu` nor a numeric `jumlah` is dropped: there would be no way to tell the
visitor which top-up they picked. `jumlah` may arrive as a string; it is
normalised to a number and formatted `Rp50.359` in `depositMessage()`.

Both lists share one picker: `QuickReplies` keeps the last opened kind
(`transactions` | `deposits`) so retry re-runs the right loader. Without a
reseller code the stock chip stays text plus notice and never calls the
endpoint; the transaction chip falls back to plain copy as before.

**No code, no lookup.** `QuickReplyConfig.code` is the decrypted reseller code
(`null` when the Authorization header failed to decrypt). With a code the chip
is the transaction picker; without one there is nothing the endpoint could
resolve, so the chip is `Bantu cek transaksi` and only fills plain copy.

## FAQ Bot

**Status:** implemented — `src/faq.ts` (content + random picker),
`src/agni/useFaqThread.ts` (bot state), rendered inside `Thread` with the
question-button styles in `src/index.css`.

A mini bot account that is part of the transcript, not a sheet. It selects five
random entries from `FAQ_ENTRIES` (34 unique questions); tapping one appends the
question as an outgoing bubble and the answer as an incoming bubble, then offers
the remaining questions plus `Tanya pertanyaan lain`, which loads five questions
that were not in the previous batch.

Tapping a question drops the current prompt, appends the question, shows the
typing dots for `REPLY_MS` (900 ms in `useFaqThread`), then appends the answer
and the next question menu together. The chip above the composer can still
collapse the bot mid-typing — the timer finishes and the answer is there when it
is reopened — but, like the canned replies, it is hidden while the draft is
non-empty; clearing the draft brings it back.

On an empty transcript the bot is shown in full. When the first history load
finds messages, the bot hides behind a small `FAQ Bot` chip pinned to the left
of the quick-reply row above the composer; tapping it puts the full bot back
into the same timeline, tapping again hides it. The chip sits outside the
scrolling canned replies, so it stays in reach after the visitor scrolls that
row to the right, but typing hides it with the rest of the row. Interacting with
the bot keeps it open through
the first incoming real message; otherwise that message collapses it to the
chip. `chat.historyLoaded` gates the decision so the full bot does not flash
before history arrives. The open/closed choice is per page load, not persisted.

Local FAQ messages and Agni rows share one timeline sorted by time, so a bot
answer lands below the operator reply that arrived before it and above the one
that arrives after. The bot is local-only on purpose: no FAQ tap reaches Agni,
so the desk does not receive self-serve questions. To add a question or change
copy, edit `FAQ_ENTRIES`; the batch size lives in `FAQ_BATCH_SIZE`.

## Reseller profile in `custom_data`

**Status:** implemented — `middleware.ts` (`GET /api/reseller`),
`src/reseller.ts`, `src/agni/identity.ts`, `src/agni/useChat.ts`.

**Needs one Vercel env var before it does anything:**

| var | scope | value |
| --- | --- | --- |
| `RESELLER_API_KEY` | server only | the `x-reseller-api-key` value, e.g. `Revisable0-Pampers6-Gurgle9` (`Bearer ` prefix optional) |
| `RESELLER_API_ORIGIN` | server only, optional | defaults to `https://help.relasimitra.com` |

Never give it a `VITE_` prefix — Vite inlines those into the public bundle.
Without the key the endpoint answers `503 reseller_lookup_not_configured`, the
client logs it and the chat opens exactly as before (name + `idmember` only).

**Current state:** the code is deployed, the var is not set yet. Changing an env
var in Vercel needs its own redeploy before the edge function sees it — so set
`RESELLER_API_KEY`, then redeploy (a push, or "Redeploy" on the deployment).
Until then `/api/reseller` stays `503` and the desk shows `apk`, `brand`,
`idmember` — i.e. the previous behaviour, no errors on screen.

**Scope the var to every environment you actually open.** Vercel vars are
per-environment: a key added only to *Production* is invisible to the *Preview*
deployments this branch produces, so a `dev` preview keeps answering `503
reseller_lookup_not_configured` while production works. Set it for
*Production and Preview* (or "All Environments").

### Checking which half is missing

Open `https://<deployment>/api/reseller` in the browser:

| response | meaning |
| --- | --- |
| chat app's HTML | that deployment predates the endpoint (stale build/alias) |
| `503 {"error":"reseller_lookup_not_configured"}` | code is live, env var missing in **this** environment |
| `401 {"error":"authorization_required"}` | wired up; only the token is missing |
| `401 {"error":"authorization_invalid"}` | token present but the brand's `CRISP_PRIVATE_KEY_BLOB_*` is missing/wrong |

### Why the lookup is not in the browser

The reseller API needs a bearer key. A client-side call would ship the key in
the JS bundle, and a dumb `/api/reseller?kode=` proxy would let anyone enumerate
`APPS0119`, `APPS0120`, … and read other resellers' balances. So:

- the browser sends the signed token it already has
  (`Authorization: <ENC Key=…>`),
- the middleware decrypts it with the brand's `CRISP_PRIVATE_KEY_BLOB_*`,
- the code in the token is the only one looked up (`?kode=` is ignored),
- the row is whitelisted field by field before leaving the server.

### What reaches the desk (flat keys, empty values dropped)

`reseller_kode`, `reseller_nama`, `reseller_pemilik`, `reseller_upline`,
`reseller_level`, `reseller_area`, `reseller_status` (`aktif`/`nonaktif`),
`reseller_daftar`, `reseller_aktivitas`, `reseller_poin`, `reseller_saldo`,
`reseller_komisi` — plus the existing `apk`, `brand`, `idmember`.

Deliberately excluded in `pickProfile()`: `pin` (transaction PIN), `nomor_ktp`,
`npwp`, `email`, `nomor_hp`, `alamat`, `keterangan`, `kode_referral`. Add a field
there if the desk genuinely needs it; never forward the raw row.

### Renewals — how existing conversations get the profile

`POST /support/session` is an **upsert** (Agni `customer_chat/mod.rs`), not an
insert: `custom_data` merges key by key, the visitor's newest conversation is
continued — an open one first, otherwise the newest resolved one — and
`name`/`email`/`avatar` are overwritten. So a second POST is the update path —
there is no `PUT` for customers, and none is needed.

That "a resolved thread is still yours" rule is the desk's, changed on
2026-12-11 (`continuing_conversation`). Before it, the desk only reused a
conversation with `status <> 'closed'`, so the first renewal after an agent
resolved the chat created a new, empty conversation for the same member: the
visitor saw their history disappear and the desk collected one thread per boot.
If the desk is ever rolled back to an older build, renewals fork again.

`src/agni/session.ts#planSession()` decides this before the boot touches Agni,
and each rule comes from the server's own behaviour:

| rule | why |
| --- | --- |
| always send a name, falling back to the last one we sent | an absent name is stored as `"Visitor"`; a renewal without one would wipe a real name |
| reuse the stored phone | `phone` is the dedupe key and keeps its first value |
| `renew` only when the payload says something new | every POST mints a session, an audit row and a `conversation.created` event even when the conversation already existed |
| only `next`'s keys are compared | the server merges, so keys we stop sending are not a reason to POST |
| the renewal is one awaited POST per boot, not per message | `src/agni/prefill.ts`-style burst debouncing is unnecessary here |

The last POSTed payload is kept per brand in `agni_sent_<website>_<brand>`. A
conversation from before this feature has no such key, so the first boot after
deploy renews it once — that is how existing chats pick up `reseller_*` without
losing their transcript. A failed renewal is logged and ignored: the resumed
session is still admitted.

### Known limits

- The renewal runs once per boot, so a reseller whose saldo changes mid-session
  is not refreshed until the next reload.
- Profile lookups are cached in memory per `brand:kode` for 2 minutes, per edge
  isolate; transactions are never cached.
- `vite dev` has no middleware, so `/api/reseller` falls through to
  `index.html`; the client treats that as "no profile" and carries on. Use
  `vercel dev` to exercise the real path.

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
