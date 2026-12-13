/**
 * `?message=` / `?text=` composer prefill.
 *
 * The wa.me-style contract the host app links with: the URL carries the text,
 * we fill the composer and stop there. The visitor presses send — nothing is
 * delivered to the desk behind their back.
 *
 * Read once at module load, not per render: the composer seeds a `useState`
 * from this value, so a re-render or a failed session `retry()` must not be
 * able to clobber a draft the visitor has already started editing.
 */

/** A hostile URL must not be able to stall the textarea's auto-grow. */
const MAX_PREFILL = 2000;

function readPrefill(): string {
  if (typeof window === "undefined") return "";
  const params = new URLSearchParams(window.location.search);
  // `?text=` is the wa.me spelling, `?message=` the one the Crisp build used.
  const raw = params.get("message") ?? params.get("text");
  if (!raw) return "";
  // URLSearchParams decodes `%0A` already; normalise CRLF and stray CR so the
  // textarea's row count matches what the sender typed.
  return raw.replace(/\r\n?/g, "\n").trim().slice(0, MAX_PREFILL);
}

export const PREFILL_DRAFT: string = readPrefill();
