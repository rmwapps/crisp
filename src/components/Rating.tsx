import { useState } from "react";
import type { AgniConversation } from "../agni/api";
import { CHAT_COPY } from "../agni/config";

/**
 * Ask for a score, and only under the desk's own conditions: the chat is
 * closed, this website collects one, and no score exists yet. A later visit
 * keeps quiet — the score is already on the conversation.
 *
 * One tap sends; the star row becomes a thank-you, and a failed POST puts the
 * row back so the visitor can try again.
 */
export function Rating({
  conversation,
  rated,
  busy,
  onRate,
}: {
  conversation: AgniConversation | null;
  /** The score submitted in this session, if any. */
  rated: number | null;
  busy: boolean;
  onRate(score: number): void;
}) {
  const [preview, setPreview] = useState(0);
  const sent = rated !== null;
  const open =
    !sent &&
    !!conversation &&
    conversation.status === "closed" &&
    conversation.csat_enabled === true &&
    !conversation.csat_score;

  if (!open && !sent) return null;

  const shown = busy ? 0 : preview || (sent ? rated : 0);

  return (
    <section className="csat" aria-live="polite">
      <p className="csat-title">
        {sent ? CHAT_COPY.ratingThanks : CHAT_COPY.ratingQuestion}
      </p>
      {!sent && (
        <div
          className="csat-stars"
          role="group"
          aria-label={CHAT_COPY.ratingLabel}
          onMouseLeave={() => setPreview(0)}
        >
          {[1, 2, 3, 4, 5].map((score) => {
            const on = score <= shown;
            return (
              <button
                key={score}
                type="button"
                className={`csat-star${on ? " on" : ""}`}
                data-score={score}
                disabled={busy}
                aria-label={`${score} / 5`}
                onMouseEnter={() => {
                  if (!busy && !sent) setPreview(score);
                }}
                onClick={() => onRate(score)}
              >
                {on ? "\u2605" : "\u2606"}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
