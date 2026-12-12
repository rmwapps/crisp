import { useEffect, useState } from "react";
import { QUICK_REPLIES } from "../agni/config";
import { FAQ_COPY } from "../faq";
import {
  depositKey,
  depositMessage,
  formatRupiah,
  formatTransactionTime,
  transactionMessage,
  type Deposit,
  type Transaction,
} from "../reseller";

export interface QuickReplyConfig {
  /**
   * Reseller code, `null` when the Authorization header could not be decrypted.
   * Doubles as the switch for the transaction and deposit replies: both lookups
   * need a code, so without one the chips fall back to plain copy.
   */
  code: string | null;
  loadTransactions(): Promise<Transaction[]>;
  loadDeposits(): Promise<Deposit[]>;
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

/** One pick list serves both chips; only the rows and copy differ. */
type PickerKind = "transactions" | "deposits";

/**
 * Canned replies above the composer.
 *
 * Every chip fills the draft instead of sending: the visitor keeps the last
 * word, and the stock notice has a chance to be read before a ticket lands in
 * the desk. Nothing here blocks the composer — the notice is an inline strip,
 * the pick lists a row of buttons, both dismissible.
 *
 * The stock chip opens the visitor's last few deposits next to its notice, so
 * "stok belum masuk" can carry the amount and date the desk needs to trace it.
 *
 * The pickers only make sense with a reseller code to look up: when decryption
 * failed the transaction chip is "Bantu cek transaksi" instead and just asks
 * for help, and the stock chip stays text plus notice.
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
  const [kind, setKind] = useState<PickerKind>("transactions");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [deposits, setDeposits] = useState<Deposit[]>([]);

  /** Decryption succeeded: there is a code, so the lookups can resolve rows. */
  const canLookup = config.code !== null;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const openPicker = async (which: PickerKind) => {
    setKind(which);
    setPicker("loading");
    try {
      if (which === "deposits") setDeposits(await config.loadDeposits());
      else setTransactions(await config.loadTransactions());
      setPicker("open");
    } catch {
      setPicker("error");
    }
  };

  const pickTransaction = (transaction: Transaction) => {
    onInsert(transactionMessage(transaction, QUICK_REPLIES.transactionHeading));
    setPicker("closed");
  };

  const pickDeposit = (deposit: Deposit) => {
    onInsert(depositMessage(deposit, QUICK_REPLIES.depositHeading));
    setPicker("closed");
  };

  const showDeposits = kind === "deposits";
  const listCopy = showDeposits
    ? {
        heading: QUICK_REPLIES.depositHeading,
        empty: QUICK_REPLIES.depositEmpty,
        failed: QUICK_REPLIES.depositFailed,
        loading: QUICK_REPLIES.depositLoading,
      }
    : {
        heading: QUICK_REPLIES.transactionHeading,
        empty: QUICK_REPLIES.transactionEmpty,
        failed: QUICK_REPLIES.transactionFailed,
        loading: QUICK_REPLIES.loading,
      };
  const busy = canLookup && picker === "loading";

  const showQuickChips = !hideChips;
  /** Typing hides the whole row, so the FAQ control gives way with it. */
  const showFaqChip = showQuickChips && faq?.visible === true;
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

      {picker === "loading" && (
        <p className="quick-note">{listCopy.loading}</p>
      )}

      {picker === "error" && (
        <p className="quick-note quick-note-error">
          {listCopy.failed}{" "}
          <button
            type="button"
            className="quick-link"
            onClick={() => void openPicker(kind)}
          >
            {QUICK_REPLIES.retry}
          </button>
        </p>
      )}

      {picker === "open" && (
        <div className="quick-list">
          <div className="quick-list-head">
            <span>{listCopy.heading}</span>
            <button
              type="button"
              className="quick-link"
              onClick={() => setPicker("closed")}
            >
              {QUICK_REPLIES.close}
            </button>
          </div>
          {showDeposits ? (
            deposits.length === 0 ? (
              <p className="quick-note">{listCopy.empty}</p>
            ) : (
              <ul>
                {deposits.map((deposit) => (
                  <li key={depositKey(deposit)}>
                    <button type="button" onClick={() => pickDeposit(deposit)}>
                      <span className="quick-row-top">
                        <strong>
                          {formatRupiah(deposit.jumlah) || "Deposit"}
                        </strong>
                        <em>{formatTransactionTime(deposit.waktu)}</em>
                      </span>
                      <span className="quick-row-bottom">
                        {deposit.statusLabel || deposit.status || "—"}
                        {deposit.tglStatus
                          ? ` · ${formatTransactionTime(deposit.tglStatus)}`
                          : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : transactions.length === 0 ? (
            <p className="quick-note">{listCopy.empty}</p>
          ) : (
            <ul>
              {transactions.map((transaction) => (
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
                disabled={disabled || busy}
                onClick={() => {
                  onInsert(QUICK_REPLIES.stockText);
                  setNotice(QUICK_REPLIES.stockNotice);
                  if (canLookup) void openPicker("deposits");
                }}
              >
                {QUICK_REPLIES.stockLabel}
              </button>
              <button
                type="button"
                className="quick-chip"
                disabled={disabled || busy}
                onClick={() => {
                  if (!canLookup) {
                    onInsert(QUICK_REPLIES.transactionFallbackText);
                    return;
                  }
                  void openPicker("transactions");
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
