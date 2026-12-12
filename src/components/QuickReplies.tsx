import { useEffect, useState } from "react";
import { QUICK_REPLIES } from "../agni/config";
import { FAQ_COPY } from "../faq";
import {
  formatTransactionTime,
  transactionMessage,
  type Transaction,
} from "../reseller";

export interface QuickReplyConfig {
  /**
   * Reseller code, `null` when the Authorization header could not be decrypted.
   * Doubles as the switch for the transaction reply: the lookup needs a code,
   * so without one the chip falls back to plain copy.
   */
  code: string | null;
  loadTransactions(): Promise<Transaction[]>;
}

/** The tiny `FAQ Bot` control, shown once real history pushes the bot away. */
export interface QuickReplyFaq {
  visible: boolean;
  open: boolean;
  onToggle(): void;
}

/** Long enough to read twice, short enough not to sit there all session. */
const NOTICE_MS = 12_000;

type Picker = "closed" | "loading" | "open" | "error";

/**
 * Canned replies above the composer.
 *
 * Every chip fills the draft instead of sending: the visitor keeps the last
 * word, and the stock notice has a chance to be read before a ticket lands in
 * the desk. Nothing here blocks the composer — the notice is an inline strip,
 * the transaction picker a row of buttons, both dismissible.
 *
 * The picker only makes sense with a reseller code to look up: when decryption
 * failed the chip is "Bantu cek transaksi" instead and just asks for help.
 */
export function QuickReplies({
  config,
  faq,
  hideChips,
  disabled,
  onInsert,
}: {
  config: QuickReplyConfig;
  faq?: QuickReplyFaq;
  /** True once the visitor has typed: chips give way to their own words. */
  hideChips: boolean;
  disabled: boolean;
  onInsert(text: string): void;
}) {
  const [notice, setNotice] = useState<string | null>(null);
  const [picker, setPicker] = useState<Picker>("closed");
  const [rows, setRows] = useState<Transaction[]>([]);

  /** Decryption succeeded: there is a code, so the lookup can resolve rows. */
  const canLookup = config.code !== null;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const openPicker = async () => {
    setPicker("loading");
    try {
      const loaded = await config.loadTransactions();
      setRows(loaded);
      setPicker("open");
    } catch {
      setPicker("error");
    }
  };

  const pickTransaction = (transaction: Transaction) => {
    onInsert(transactionMessage(transaction, QUICK_REPLIES.transactionHeading));
    setPicker("closed");
  };

  const showFaqChip = faq?.visible === true;
  const showQuickChips = !hideChips;
  /** The FAQ control survives typing; the canned replies do not. */
  const showChips = showQuickChips || showFaqChip;
  if (!showChips && !notice && picker === "closed") return null;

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

      {picker === "loading" && <p className="quick-note">{QUICK_REPLIES.loading}</p>}

      {picker === "error" && (
        <p className="quick-note quick-note-error">
          {QUICK_REPLIES.transactionFailed}{" "}
          <button type="button" className="quick-link" onClick={() => void openPicker()}>
            {QUICK_REPLIES.retry}
          </button>
        </p>
      )}

      {picker === "open" && (
        <div className="quick-list">
          <div className="quick-list-head">
            <span>{QUICK_REPLIES.transactionHeading}</span>
            <button
              type="button"
              className="quick-link"
              onClick={() => setPicker("closed")}
            >
              {QUICK_REPLIES.close}
            </button>
          </div>
          {rows.length === 0 ? (
            <p className="quick-note">{QUICK_REPLIES.transactionEmpty}</p>
          ) : (
            <ul>
              {rows.map((transaction) => (
                <li key={transaction.kode}>
                  <button type="button" onClick={() => pickTransaction(transaction)}>
                    <span className="quick-row-top">
                      <strong>{transaction.produk || transaction.kode}</strong>
                      <em>{formatTransactionTime(transaction.waktu)}</em>
                    </span>
                    <span className="quick-row-bottom">
                      {transaction.kode}
                      {transaction.tujuan ? ` · ${transaction.tujuan}` : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {showChips && (
        <div className="quick-row" role="group" aria-label={QUICK_REPLIES.heading}>
          {showFaqChip && faq && (
            <button
              type="button"
              className={`quick-chip faq-chip${faq.open ? " on" : ""}`}
              aria-pressed={faq.open}
              onClick={faq.onToggle}
            >
              {FAQ_COPY.chip}
            </button>
          )}
          {showQuickChips && (
            <div className="quick-chips">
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
                disabled={disabled || (canLookup && picker === "loading")}
                onClick={() => {
                  if (!canLookup) {
                    onInsert(QUICK_REPLIES.transactionFallbackText);
                    return;
                  }
                  void openPicker();
                }}
              >
                {canLookup
                  ? QUICK_REPLIES.transactionLabel
                  : QUICK_REPLIES.transactionFallbackLabel}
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
      )}
    </div>
  );
}
