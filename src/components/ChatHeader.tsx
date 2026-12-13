import { useEffect, useState } from "react";
import type { AgniAgent } from "../agni/api";

/**
 * The header names the operator who answered — a person, not a logo — and
 * falls back to the brand's apk name and its chat icon until someone does.
 */
export function ChatHeader({
  title,
  subtitle,
  agent,
  agentAvatar,
}: {
  title: string;
  subtitle: string;
  /** Who the desk says is answering; `null` before anyone has. */
  agent: AgniAgent | null;
  /** `agent.avatar_url` resolved against the API origin. */
  agentAvatar: string | null;
}) {
  const name = (agent?.name || "").trim();
  /**
   * A face that will not load is worse than no face: the browser's broken-image
   * glyph sits in the header. Fall back to the chat icon instead.
   */
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [agentAvatar]);
  const face = agentAvatar && !failed ? agentAvatar : null;

  return (
    <header className="chat-head">
      <span className="chat-mark" aria-hidden="true">
        {face ? (
          <img src={face} alt="" onError={() => setFailed(true)} />
        ) : (
          <svg viewBox="0 0 24 24">
            <path d="M4.2 2.5h15.6A3.7 3.7 0 0 1 23.5 6.2v8.4a3.7 3.7 0 0 1-3.7 3.7h-5.9l-4 3.4a.9.9 0 0 1-1.5-.7v-2.7H4.2a3.7 3.7 0 0 1-3.7-3.7V6.2A3.7 3.7 0 0 1 4.2 2.5z" />
          </svg>
        )}
      </span>
      <div className="chat-head-text">
        <h1>{name || title}</h1>
        <p>{subtitle}</p>
      </div>
    </header>
  );
}
