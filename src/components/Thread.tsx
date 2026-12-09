import { useEffect, useMemo, useRef, useState } from "react";
import type { AgniAttachment, AgniClient, AgniMessage } from "../agni/api";
import { renderMarkdown } from "../agni/markdown";
import type { Chat } from "../agni/useChat";

/** Consecutive lines from one author, within five minutes, are one block. */
const GROUP_WINDOW_MS = 5 * 60 * 1000;

function isOut(message: AgniMessage): boolean {
  return message.author_kind === "customer";
}

function authorOf(message: AgniMessage): string {
  if (isOut(message)) return "Anda";
  return (message.author && message.author.name) || "Support";
}

function groupKey(message: AgniMessage): string {
  return `${isOut(message) ? "out" : "in"}|${authorOf(message)}`;
}

function formatTime(at: number): string {
  return new Date(at).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface Row {
  message: AgniMessage;
  out: boolean;
  author: string;
  at: number;
  grouped: boolean;
  showTime: boolean;
}

function buildRows(messages: AgniMessage[]): Row[] {
  return messages.map((message, index) => {
    const at = new Date(message.created_at).getTime();
    const previous = index > 0 ? messages[index - 1] : null;
    const grouped = previous
      ? groupKey(previous) === groupKey(message) &&
        at - new Date(previous.created_at).getTime() >= 0 &&
        at - new Date(previous.created_at).getTime() < GROUP_WINDOW_MS
      : false;
    return {
      message,
      out: isOut(message),
      author: authorOf(message),
      at,
      grouped,
      showTime: true,
    };
  }).map((row, index, all) => ({
    ...row,
    // The block carries one timestamp: the last row keeps it.
    showTime: !all[index + 1]?.grouped,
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
}: {
  row: Row;
  client: AgniClient;
  onGrow: () => void;
}) {
  const text = row.message.body || "";
  const hasText = text.trim().length > 0;

  return (
    <div
      className={`row ${row.out ? "out" : "in"}${row.grouped ? " grouped" : ""}`}
      data-id={row.message.id}
    >
      <div className="stack">
        {!row.out && !row.grouped && <p className="who">{row.author}</p>}

        {hasText && (
          <div
            className="bubble"
            dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }}
          />
        )}

        {row.message.attachments && row.message.attachments.length > 0 && (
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
  const rows = useMemo(() => buildRows(chat.messages), [chat.messages]);

  const toEnd = () => {
    const element = scroller.current;
    if (!element) return;
    pinned.current = true;
    element.scrollTop = element.scrollHeight;
  };

  useEffect(() => {
    if (pinned.current) toEnd();
  }, [rows.length]);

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
          key={row.message.id}
          row={row}
          client={client}
          onGrow={() => {
            if (pinned.current) toEnd();
          }}
        />
      ))}
    </main>
  );
}
