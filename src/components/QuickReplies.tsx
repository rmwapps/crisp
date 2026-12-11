import { useEffect, useState } from "react";
import { QUICK_REPLIES } from "../agni/config";

export interface QuickReplyConfig {
  /** Reseller code for the replies that name it; `null` when decryption failed. */
  code: string | null;
}

/** Long enough to read twice, short enough not to sit there all session. */
const NOTICE_MS = 12_000;

/**
 * Canned replies above the composer.
 *
 * Every chip fills the draft instead of sending: the visitor keeps the last
 * word, and the stock notice has a chance to be read before a ticket lands in
 * the desk. Nothing here blocks the composer — the notice is an inline strip.
 *
 * No transaction lookup: the desk finds the transaction from the reseller code,
 * so the chip only asks for help and the visitor adds nothing.
 */
export function QuickReplies({
  config,
  hideChips,
  disabled,
  onInsert,
}: {
  config: QuickReplyConfig;
  /** True once the visitor has typed: chips give way to their own words. */
  hideChips: boolean;
  disabled: boolean;
  onInsert(text: string): void;
}) {
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const showChips = !hideChips;
  if (!showChips && !notice) return null;

  return (
    <div className="quick">
      {notice && (
        <div className="quick-notice" role="status">
          <p>{notice}</p>
          <button
            type="button"
            className="quick-link"
            onClick={() => setNotice(null)}
          >
            {QUICK_REPLIES.close}
          </button>
        </div>
      )}

      {showChips && (
        <div className="quick-chips" role="group" aria-label={QUICK_REPLIES.heading}>
          <button
            type="button"
            className="quick-chip"
            disabled={disabled}
            onClick={() => {
              onInsert(QUICK_REPLIES.stockText);
              setNotice(QUICK_REPLIES.stockNotice);
            }}
          >
            {QUICK_REPLIES.stockLabel}
          </button>
          <button
            type="button"
            className="quick-chip"
            disabled={disabled}
            onClick={() => onInsert(QUICK_REPLIES.transactionText(config.code))}
          >
            {QUICK_REPLIES.transactionLabel}
          </button>
          <button
            type="button"
            className="quick-chip"
            disabled={disabled}
            onClick={() => onInsert(QUICK_REPLIES.limitedText(config.code))}
          >
            {QUICK_REPLIES.limitedLabel}
          </button>
          <button
            type="button"
            className="quick-chip"
            disabled={disabled}
            onClick={() => {
              onInsert(QUICK_REPLIES.nominalText);
              setNotice(QUICK_REPLIES.nominalNotice);
            }}
          >
            {QUICK_REPLIES.nominalLabel}
          </button>
          <button
            type="button"
            className="quick-chip"
            disabled={disabled}
            onClick={() => onInsert(QUICK_REPLIES.followUpText)}
          >
            {QUICK_REPLIES.followUpLabel}
          </button>
        </div>
      )}
    </div>
  );
}
