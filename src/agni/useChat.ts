import { useCallback, useEffect, useRef, useState } from "react";
import type { AgniClient, AgniMessage, AgniSession } from "./api";
import type { Identity } from "./identity";
import { createNotifier } from "./notifier";
import { debug } from "../DebugPanel";
import type { BrandKey } from "../brand";
import { planSession } from "./session";

export interface Chat {
  started: boolean;
  messages: AgniMessage[];
  error: string | null;
  uploading: boolean;
  sending: boolean;
  send(text: string): Promise<boolean>;
  attach(files: File[], text: string): Promise<boolean>;
  typing(text: string): void;
  retry(): void;
  dismissError(): void;
}

interface Actions {
  send(text: string, attachmentIds?: string[]): Promise<boolean>;
  attach(files: File[], text: string): Promise<boolean>;
  typing(text: string): void;
}

const TYPING_IDLE_MS = 700;
const TYPING_HEARTBEAT_MS = 2500;
const POLL_MS = 3000;
const RECONNECT_MS = 2500;

/**
 * Port of Agni's hosted support page logic.
 *
 * Differences from the hosted file, all deliberate:
 *   - the session boot waits for the decrypted identity, so the conversation is
 *     created with the member id as its name instead of "Visitor";
 *   - storage keys are namespaced per brand;
 *   - the voice-note recorder is gone (the APK strips it, as it did on Crisp);
 *   - server-side branding is not fetched — copy and colour come from `brand.ts`;
 *   - rendering is React's, so grouping/timestamps are derived instead of
 *     mutating the DOM.
 */
export function useChat(
  client: AgniClient,
  brand: BrandKey,
  identity: Promise<Identity>,
  title: string,
): Chat {
  const [started, setStarted] = useState(false);
  const [messages, setMessages] = useState<AgniMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);

  const actions = useRef<Actions | null>(null);
  const [attempt, setAttempt] = useState(0);

  const fail = useCallback((cause: unknown) => {
    const message =
      cause instanceof Error && cause.message
        ? cause.message
        : "Something went wrong.";
    debug("[agni-error]", message);
    setError(message);
    window.setTimeout(() => setError((current) => (current === message ? null : current)), 6000);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const notifier = createNotifier(client.apiOrigin());
    const seen = new Set<string>();
    let socket: WebSocket | null = null;
    let pollTimer: number | null = null;
    let reconnectTimer: number | null = null;
    let typingTimer: number | null = null;
    let typingSentAt = 0;
    let typingSentText = "";
    let unread = 0;
    let live = false;
    let lastBody = "";

    function setTitle(extra: number) {
      document.title = extra > 0 ? `(${extra}) ${title}` : title;
    }

    function clearUnread() {
      if (unread === 0) return;
      unread = 0;
      setTitle(0);
    }

    function mergeMessage(message: AgniMessage | null, quiet: boolean) {
      if (!message || !message.id || seen.has(message.id)) return;
      seen.add(message.id);
      setMessages((prev) => [...prev, message]);

      if (message.author_kind === "customer") return;
      if (quiet) return;

      client.markRead();
      notifier.chime();

      if (document.visibilityState !== "visible" || !document.hasFocus()) {
        notifier.show(
          (message.author && message.author.name) || "Support",
          (message.body || "").slice(0, 120),
        );
        unread += 1;
        setTitle(unread);
      }
    }

    function dropMessage(id: string) {
      seen.delete(id);
      setMessages((prev) => prev.filter((message) => message.id !== id));
    }

    async function loadMessages(quiet = false) {
      const rows = await client.messages(100);
      for (const row of rows) mergeMessage(row, quiet);
    }

    function stopPolling() {
      if (pollTimer === null) return;
      window.clearInterval(pollTimer);
      pollTimer = null;
    }

    function beginPolling() {
      if (pollTimer !== null) return;
      pollTimer = window.setInterval(() => {
        if (document.visibilityState !== "visible") return;
        loadMessages().catch(() => {});
      }, POLL_MS);
    }

    function connectSocket() {
      if (!live || !client.token()) return;
      if (
        socket &&
        (socket.readyState === WebSocket.CONNECTING ||
          socket.readyState === WebSocket.OPEN)
      )
        return;

      const url = client.socketURL();
      if (!url) return;

      let ws: WebSocket;
      try {
        ws = new WebSocket(url, ["agni", `agni.${client.token()}`]);
      } catch (cause) {
        debug("[agni-socket] open failed", cause);
        return;
      }
      socket = ws;

      ws.onopen = () => {
        debug("[agni-socket] open");
        stopPolling();
      };
      ws.onmessage = (event) => {
        let payload: {
          kind?: string;
          message?: AgniMessage;
          deleted_message_id?: string;
        } | null = null;
        try {
          payload = JSON.parse(event.data as string);
        } catch {
          return;
        }
        if (!payload) return;
        if (payload.kind === "message.deleted" && payload.deleted_message_id) {
          dropMessage(payload.deleted_message_id);
          return;
        }
        if (payload.kind !== "message") return;
        mergeMessage(payload.message ?? null, false);
      };
      ws.onclose = () => {
        socket = null;
        if (cancelled) return;
        beginPolling();
        if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
        reconnectTimer = window.setTimeout(connectSocket, RECONNECT_MS);
      };
      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          /* the close handler reconnects */
        }
      };
    }

    function sendTyping(text: string, force: boolean) {
      if (!socket || socket.readyState !== WebSocket.OPEN) return;
      const trimmed = text.slice(0, 400);
      if (!force && trimmed.trim().length === 0) return;
      const now = Date.now();
      if (
        !force &&
        now - typingSentAt < TYPING_IDLE_MS &&
        trimmed.length >= typingSentText.length
      )
        return;
      if (!force && trimmed === typingSentText && trimmed.trim().length > 0)
        return;
      typingSentAt = now;
      typingSentText = trimmed;
      try {
        socket.send(JSON.stringify({ type: "typing", text: trimmed }));
      } catch {
        /* a dropped frame is not worth a reconnect */
      }
    }

    function announceTyping(text: string) {
      sendTyping(text, false);
      if (typingTimer !== null) return;
      typingTimer = window.setInterval(() => {
        if (lastBody.trim().length === 0) {
          retractTyping();
          return;
        }
        sendTyping(lastBody, false);
      }, TYPING_HEARTBEAT_MS);
    }

    function retractTyping() {
      if (typingTimer !== null) {
        window.clearInterval(typingTimer);
        typingTimer = null;
      }
      if (typingSentText.length === 0) return;
      typingSentText = "";
      sendTyping("", true);
    }

    async function send(text: string, attachmentIds: string[] = []) {
      const body = text.trim();
      if (body.length === 0 && attachmentIds.length === 0) return false;
      setSending(true);
      try {
        const message = await client.send(body, attachmentIds);
        retractTyping();
        mergeMessage(message, true);
        return true;
      } catch (cause) {
        fail(cause);
        return false;
      } finally {
        setSending(false);
      }
    }

    async function attach(files: File[], text: string) {
      if (files.length === 0) return false;
      setUploading(true);
      try {
        const ids: string[] = [];
        for (const file of files) {
          const id = await client.upload(file, file.name);
          if (id) ids.push(id);
        }
        setUploading(false);
        return await send(text, ids);
      } catch (cause) {
        setUploading(false);
        fail(cause);
        return false;
      }
    }

    function admit(session: AgniSession) {
      if (session.token) client.rememberToken(session.token);
      live = true;
      setStarted(true);
      debug("[agni-session] admitted", !!session.customer);
    }

    async function boot() {
      let resolved: Identity;
      try {
        resolved = await identity;
      } catch (cause) {
        debug("[agni-identity] failed", cause);
        resolved = { name: null, source: "none", profile: null };
      }
      if (cancelled) return;
      debug("[agni-identity]", resolved.source, resolved.name || "(none)");

      const visitor = client.visitorId();
      const { payload, renew } = planSession({
        resolved,
        remembered: client.sent(),
        visitor,
        brand,
      });

      const snapshot = () => ({
        name: payload.name || "",
        phone: payload.phone,
        customData: payload.customData ?? {},
      });

      let session: AgniSession | null = null;
      try {
        session = await client.resume();
      } catch {
        session = null;
      }
      if (cancelled) return;

      try {
        if (!session) {
          session = await client.start(payload);
          client.rememberSent(snapshot());
        } else if (renew) {
          /**
           * `POST /support/session` is an upsert: custom_data merges key by key
           * and the existing conversation is reused, so this is how a visitor
           * whose conversation predates the profile gets it — without losing
           * the transcript or opening a second chat. Sent at most once per
           * boot, and only when the payload differs from the last one.
           */
          debug("[agni-renew] updating stored identity and custom_data");
          try {
            session = await client.start(payload);
            client.rememberSent(snapshot());
          } catch (cause) {
            // A failed renewal must not cost the visitor their session.
            debug("[agni-renew] skipped:", cause);
          }
        }
        if (cancelled) return;
        admit(session);
        await loadMessages(true);
        if (cancelled) return;
        client.markRead();
        beginPolling();
        connectSocket();
      } catch (cause) {
        fail(cause);
      }
    }

    function onVisible() {
      if (document.visibilityState !== "visible") return;
      clearUnread();
      if (live) client.markRead();
    }

    function onGesture() {
      notifier.prime();
    }

    actions.current = {
      send,
      attach,
      typing: (text: string) => {
        lastBody = text;
        if (!live) return;
        announceTyping(text);
      },
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    document.addEventListener("pointerdown", onGesture, { once: true });
    document.addEventListener("keydown", onGesture, { once: true });

    void boot();

    return () => {
      cancelled = true;
      live = false;
      actions.current = null;
      stopPolling();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (typingTimer !== null) window.clearInterval(typingTimer);
      try {
        socket?.close();
      } catch {
        /* already gone */
      }
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("pointerdown", onGesture);
      document.removeEventListener("keydown", onGesture);
    };
  }, [attempt, brand, client, fail, identity, title]);

  const send = useCallback(
    (text: string) => actions.current?.send(text) ?? Promise.resolve(false),
    [],
  );
  const attach = useCallback(
    (files: File[], text: string) =>
      actions.current?.attach(files, text) ?? Promise.resolve(false),
    [],
  );
  const typing = useCallback((text: string) => actions.current?.typing(text), []);
  const retry = useCallback(() => {
    setMessages([]);
    setStarted(false);
    setError(null);
    setAttempt((value) => value + 1);
  }, []);
  const dismissError = useCallback(() => setError(null), []);

  return {
    started,
    messages,
    error,
    uploading,
    sending,
    send,
    attach,
    typing,
    retry,
    dismissError,
  };
}
