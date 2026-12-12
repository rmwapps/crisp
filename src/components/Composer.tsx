import { useEffect, useRef, useState } from "react";
import {
  QuickReplies,
  type QuickReplyConfig,
  type QuickReplyFaq,
} from "./QuickReplies";

/**
 * A phone sends with the button, never with the return key: the on-screen
 * keyboard has no Shift, so a stray Enter would post a half-written sentence.
 * Coarse pointer or the compact layout, read at key time so a rotation takes
 * effect at once.
 */
function isMobileComposer(): boolean {
  return (
    (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
    window.innerWidth <= 640
  );
}

export function Composer({
  placeholder,
  initialDraft = "",
  busy,
  hidden,
  quickReplies,
  faq,
  onSend,
  onAttach,
  onTyping,
}: {
  placeholder: string;
  /** `?message=` / `?text=` text from the host app; fills the box, never sends. */
  initialDraft?: string;
  busy: boolean;
  hidden: boolean;
  /** Canned replies above the field; omitted when they should not show. */
  quickReplies?: QuickReplyConfig;
  /** The compact `FAQ Bot` button once the thread has history. */
  faq?: QuickReplyFaq;
  onSend(text: string): Promise<boolean>;
  onAttach(files: File[], text: string): Promise<boolean>;
  onTyping(text: string): void;
}) {
  const [draft, setDraft] = useState(initialDraft);
  const textarea = useRef<HTMLTextAreaElement | null>(null);
  const picker = useRef<HTMLInputElement | null>(null);

  /** Grow with the wrapped text, stop at 40% of the viewport, then scroll. */
  const grow = () => {
    const element = textarea.current;
    if (!element) return;
    element.style.height = "auto";
    const ceiling = Math.max(Math.round(window.innerHeight * 0.4), 38);
    const wanted = element.scrollHeight;
    if (!wanted) return;
    element.style.height = `${Math.min(wanted, ceiling)}px`;
    element.style.overflowY = wanted > ceiling ? "auto" : "hidden";
  };

  useEffect(() => {
    window.addEventListener("resize", grow);
    return () => window.removeEventListener("resize", grow);
  }, []);

  /**
   * A hidden textarea reports scrollHeight 0, so the first useful measurement
   * only happens once the session is admitted and the composer is shown. A
   * prefilled draft must be at full height the moment it appears.
   */
  useEffect(() => {
    if (hidden) return;
    requestAnimationFrame(grow);
  }, [hidden]);

  const canSend = draft.trim().length > 0 && !busy;

  /**
   * A quick reply writes into the draft, never into Agni: the visitor reviews
   * the text (the reseller code, the chosen transaction) and presses send.
   */
  const insert = (text: string) => {
    setDraft(text);
    requestAnimationFrame(() => {
      grow();
      textarea.current?.focus();
    });
  };

  const submit = async () => {
    if (!canSend) return;
    const text = draft;
    const sent = await onSend(text);
    if (!sent) return;
    setDraft("");
    onTyping("");
    requestAnimationFrame(() => {
      grow();
      textarea.current?.focus();
    });
  };

  const attach = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const sent = await onAttach(Array.from(files), draft);
    if (picker.current) picker.current.value = "";
    if (!sent) return;
    setDraft("");
    onTyping("");
    requestAnimationFrame(grow);
  };

  return (
    <div className="composer-shell" hidden={hidden}>
      {quickReplies && (
        <QuickReplies
          config={quickReplies}
          faq={faq}
          hideChips={draft.trim().length > 0}
          disabled={busy}
          onInsert={insert}
        />
      )}

      <footer id="composer" className="composer">
        <button
          className="tool"
          type="button"
          aria-label="Lampirkan file"
          title="Lampirkan file"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          <svg viewBox="0 0 24 24">
            <path d="M21 11.5l-8.4 8.4a5.5 5.5 0 0 1-7.8-7.8l9-9a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8" />
          </svg>
        </button>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          accept="image/*,audio/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.zip"
          onChange={(event) => void attach(event.target.files)}
        />

        {busy && <span className="uploading">Mengunggah…</span>}

        <textarea
          ref={textarea}
          id="draft"
          rows={1}
          placeholder={placeholder}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            onTyping(event.target.value);
            grow();
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !isMobileComposer()
            ) {
              event.preventDefault();
              void submit();
            }
          }}
        />

        <button
          className="send"
          id="send"
          type="button"
          aria-label="Kirim"
          disabled={!canSend}
          onClick={() => void submit()}
        >
          <svg viewBox="0 0 24 24">
            <path d="M3.4 20.4l17.5-8.4L3.4 3.6l.1 6.6 12.3 1.8-12.3 1.8z" />
          </svg>
        </button>
      </footer>
    </div>
  );
}
