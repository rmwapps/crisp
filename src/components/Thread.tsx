import { useEffect, useMemo, useRef, useState } from "react";
import type { AgniAttachment, AgniClient, AgniMessage } from "../agni/api";
import { renderMarkdown } from "../agni/markdown";
import { useFaqThread, type FaqMessage } from "../agni/useFaqThread";
import type { Chat } from "../agni/useChat";
import { FAQ_COPY, type FaqEntry } from "../faq";

/** Consecutive lines from one author, within five minutes, are one block. */
const GROUP_WINDOW_MS = 5 * 60 * 1000;

function isOut(message: AgniMessage): boolean {
  return message.author_kind === "customer";
}

function authorOf(message: AgniMessage): string {
  if (isOut(message)) return "Anda";
  return (message.author && message.author.name) || "Support";
}

function formatTime(at: number): string {
  return new Date(at).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function messageTime(message: AgniMessage): number {
  const at = Date.parse(message.created_at);
  return Number.isFinite(at) ? at : 0;
}

type TimelineItem =
  | { kind: "message"; at: number; message: AgniMessage }
  | { kind: "faq"; at: number; faq: FaqMessage };

/**
 * One timeline for two sources: the desk's messages and the local FAQ bot.
 * Sorting by time is what keeps a bot answer below the operator reply that
 * arrived a minute earlier — and above the one that arrives a minute later.
 * The sort is stable, so rows sharing a millisecond keep their own order.
 */
function buildTimeline(
  messages: AgniMessage[],
  faqMessages: FaqMessage[],
): TimelineItem[] {
  const items: TimelineItem[] = [
    ...messages.map((message) => ({
      kind: "message" as const,
      at: messageTime(message),
      message,
    })),
    ...faqMessages.map((faq) => ({
      kind: "faq" as const,
      at: faq.at,
      faq,
    })),
  ];

  return items.sort((a, b) => {
    if (a.at !== b.at) return a.at - b.at;
    if (a.kind === b.kind) return 0;
    return a.kind === "message" ? -1 : 1;
  });
}

interface BaseRow {
  key: string;
  at: number;
  out: boolean;
  author: string;
  grouped: boolean;
  showTime: boolean;
}

interface MessageRow extends BaseRow {
  kind: "message";
  message: AgniMessage;
}

interface FaqRow extends BaseRow {
  kind: "faq";
  faq: FaqMessage;
}

type Row = MessageRow | FaqRow;

function buildRows(items: TimelineItem[]): Row[] {
  const rows: Row[] = [];

  for (const item of items) {
    const out = item.kind === "faq" ? item.faq.out : isOut(item.message);
    const author =
      item.kind === "faq"
        ? out
          ? "Anda"
          : FAQ_COPY.title
        : authorOf(item.message);
    const previous = rows[rows.length - 1];
    const grouped =
      previous !== undefined &&
      previous.out === out &&
      previous.author === author &&
      item.at >= previous.at &&
      item.at - previous.at < GROUP_WINDOW_MS;

    const base: BaseRow = {
      key: item.kind === "faq" ? item.faq.id : item.message.id,
      at: item.at,
      out,
      author,
      grouped,
      showTime: true,
    };

    rows.push(
      item.kind === "faq"
        ? { ...base, kind: "faq", faq: item.faq }
        : { ...base, kind: "message", message: item.message },
    );
  }

  return rows.map((row, index) => ({
    ...row,
    // The block carries one timestamp: the last row keeps it.
    showTime: !rows[index + 1]?.grouped,
  }));
}

function Attachment({
  client,
  attachment,
  onGrow,
}: {
  client: AgniClient;
  attachment: AgniAttachment;
  onGrow: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    client
      .attachmentURL(attachment)
      .then((next) => {
        if (alive) setUrl(next);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attachment, client]);

  if (failed)
    return (
      <span className="file-link">
        {(attachment.file_name || "Lampiran") + " — tidak tersedia"}
      </span>
    );
  if (!url) return null;

  if (attachment.kind === "image")
    return (
      <a href={url} target="_blank" rel="noopener noreferrer">
        <img
          className="file-image"
          src={url}
          alt={attachment.file_name || "Gambar"}
          onLoad={onGrow}
        />
      </a>
    );

  if (attachment.kind === "audio")
    return (
      <audio
        className="file-audio"
        controls
        preload="metadata"
        src={url}
        onLoadedMetadata={onGrow}
      />
    );

  return (
    <a
      className="file-link"
      href={url}
      download={attachment.file_name || "file"}
      onClick={onGrow}
    >
      {attachment.file_name || "Lampiran"}
    </a>
  );
}

function RowView({
  row,
  client,
  onGrow,
  onFaqAsk,
  onFaqRefresh,
}: {
  row: Row;
  client: AgniClient;
  onGrow: () => void;
  onFaqAsk(entry: FaqEntry): void;
  onFaqRefresh(): void;
}) {
  const text = row.kind === "faq" ? row.faq.body : row.message.body || "";
  const hasText = text.trim().length > 0;
  const isFaqMenu = row.kind === "faq" && row.faq.menu === true;

  return (
    <div
      className={`row ${row.out ? "out" : "in"}${row.grouped ? " grouped" : ""}`}
      data-id={row.key}
    >
      <div className={`stack${isFaqMenu ? " faq-stack" : ""}`}>
        {!row.out && !row.grouped && <p className="who">{row.author}</p>}

        {isFaqMenu && row.kind === "faq" ? (
          <div className="bubble">
            {hasText && (
              <div
                dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }}
              />
            )}
            {row.faq.options && row.faq.options.length > 0 && (
              <div
                className="faq-options"
                role="group"
                aria-label={FAQ_COPY.menuFirst}
              >
                {row.faq.options.map((entry) => (
                  <button
                    key={entry.question}
                    type="button"
                    onClick={() => onFaqAsk(entry)}
                  >
                    {entry.question}
                  </button>
                ))}
              </div>
            )}
            <button type="button" className="faq-more" onClick={onFaqRefresh}>
              {FAQ_COPY.refresh}
            </button>
          </div>
        ) : (
          hasText && (
            <div
              className="bubble"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }}
            />
          )
        )}

        {row.kind === "message" &&
          row.message.attachments &&
          row.message.attachments.length > 0 && (
            <div className="files">
              {row.message.attachments.map((attachment) => (
                <Attachment
                  key={attachment.id}
                  client={client}
                  attachment={attachment}
                  onGrow={onGrow}
                />
              ))}
            </div>
          )}

        {row.showTime && <div className="time">{formatTime(row.at)}</div>}
      </div>
    </div>
  );
}

export function Thread({
  client,
  chat,
  greeting,
  intro,
  retryLabel,
}: {
  client: AgniClient;
  chat: Chat;
  greeting: string;
  intro: string;
  retryLabel: string;
}) {
  const scroller = useRef<HTMLElement | null>(null);
  const pinned = useRef(true);
  const faq = useFaqThread();
  /** Explicitly opened on a thread that already has history. */
  const [faqExpanded, setFaqExpanded] = useState(false);
  /** Keep the full bot visible after the first tap, even if chat starts. */
  const [faqEngaged, setFaqEngaged] = useState(false);

  const hasHistory = chat.messages.length > 0;
  /** Full bot only while the transcript is empty, or after opening/using it. */
  const faqVisible =
    chat.historyLoaded && (!hasHistory || faqExpanded || faqEngaged);
  const showFaqToggle = chat.started && chat.historyLoaded && hasHistory;

  const rows = useMemo(
    () =>
      chat.started
        ? buildRows(
            buildTimeline(
              chat.messages,
              faqVisible ? faq.messages : [],
            ),
          )
        : [],
    [chat.messages, chat.started, faq.messages, faqVisible],
  );

  const toEnd = () => {
    const element = scroller.current;
    if (!element) return;
    pinned.current = true;
    element.scrollTop = element.scrollHeight;
  };

  // A new prompt can replace the old one without changing the row count (the
  // FAQ refresh), so the last key matters as much as the length.
  const lastKey = rows[rows.length - 1]?.key;

  useEffect(() => {
    if (pinned.current) toEnd();
  }, [rows.length, lastKey]);

  const askFaq = (entry: FaqEntry) => {
    setFaqEngaged(true);
    faq.ask(entry);
  };

  const refreshFaq = () => {
    setFaqEngaged(true);
    faq.refresh();
  };

  const toggleFaq = () => {
    const open = faqExpanded || faqEngaged;
    setFaqExpanded(!open);
    setFaqEngaged(false);
  };

  return (
    <main
      id="thread"
      className="thread"
      ref={scroller}
      onScroll={() => {
        const element = scroller.current;
        if (!element) return;
        pinned.current =
          element.scrollHeight - element.scrollTop - element.clientHeight <= 48;
      }}
    >
      {!chat.started && (
        <div className="intro">
          <h2>{greeting}</h2>
          <p>{intro}</p>
          {chat.error && (
            <button type="button" onClick={chat.retry}>
              {retryLabel}
            </button>
          )}
        </div>
      )}

      {rows.map((row) => (
        <RowView
          key={row.key}
          row={row}
          client={client}
          onGrow={() => {
            if (pinned.current) toEnd();
          }}
          onFaqAsk={askFaq}
          onFaqRefresh={refreshFaq}
        />
      ))}

      {showFaqToggle && (
        <div className="faq-collapse">
          <button
            type="button"
            className="faq-toggle"
            aria-expanded={faqVisible}
            onClick={toggleFaq}
          >
            <span className="faq-toggle-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M12 2a1 1 0 0 1 1 1v1h2.6A4.4 4.4 0 0 1 20 8.4v7.2a4.4 4.4 0 0 1-4.4 4.4H8.4A4.4 4.4 0 0 1 4 15.6V8.4A4.4 4.4 0 0 1 8.4 4H11V3a1 1 0 0 1 1-1ZM9 10a1.4 1.4 0 1 0 0 2.8A1.4 1.4 0 0 0 9 10Zm6 0a1.4 1.4 0 1 0 0 2.8A1.4 1.4 0 0 0 15 10Zm-6.6 5.2a.9.9 0 0 0 0 1.8h7.2a.9.9 0 0 0 0-1.8H8.4Z" />
              </svg>
            </span>
            <span className="faq-toggle-text">
              <strong>{FAQ_COPY.title}</strong>
              <small>
                {faqVisible ? FAQ_COPY.toggleOpen : FAQ_COPY.toggleClosed}
              </small>
            </span>
            <svg
              className="faq-toggle-chevron"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </div>
      )}
    </main>
  );
}
