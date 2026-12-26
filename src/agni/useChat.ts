import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AgniAgent,
  AgniClient,
  AgniConversation,
  AgniMessage,
  AgniSession,
} from "./api";
import type { Identity } from "./identity";
import { createNotifier } from "./notifier";
import { debug } from "../DebugPanel";
import type { BrandKey } from "../brand";
import { planSession } from "./session";

export interface Chat {
  started: boolean;
  /** True once the first history load finished, so "no messages" is real. */
  historyLoaded: boolean;
  messages: AgniMessage[];
  error: string | null;
  uploading: boolean;
  sending: boolean;
  /** The operator who answered last, for the header's name and face. */
  agent: AgniAgent | null;
  /** The desk's view of this chat: `status`, `csat_enabled`, `csat_score`. */
  conversation: AgniConversation | null;
  /** The score just submitted, so the prompt can thank instead of ask. */
  rated: number | null;
  ratingBusy: boolean;
  send(text: string): Promise<boolean>;
  attach(files: File[], text: string): Promise<boolean>;
  typing(text: string): void;
  rate(score: number): Promise<boolean>;
  retry(): void;
  dismissError(): void;
}

interface Actions {
  send(text: string, attachmentIds?: string[]): Promise<boolean>;
  attach(files: File[], text: string): Promise<boolean>;
  typing(text: string): void;
  rate(score: number): Promise<boolean>;
}

const TYPING_IDLE_MS = 700;
const TYPING_HEARTBEAT_MS = 2500;
const POLL_MS = 3000;
const RECONNECT_MS = 2500;
/** The desk caps a message page at 100; a long thread is walked in pages. */
const MESSAGE_PAGE_LIMIT = 100;
/** Safety ceiling: 50 pages = 5,000 messages, far beyond any real thread. */
const MAX_HISTORY_PAGES = 50;

function sortMessages(rows: AgniMessage[]): AgniMessage[] {
  return rows.slice().sort((a, b) => {
    const at = Date.parse(a.created_at);
    const bt = Date.parse(b.created_at);
    if (!Number.isNaN(at) && !Number.isNaN(bt) && at !== bt) return at - bt;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Port of Agni's hosted support page logic.
 *
 * Differences from the hosted file, all deliberate:
 *   - the session boot waits for the decrypted identity, so the conversation is
 *     created with the member id as its name instead of "Visitor";
 *   - storage keys are namespaced per brand;
 *   - the voice-note recorder is gone (the APK strips it, as it did on Crisp);
 *   - copy and colour come from `brand.ts`, not the desk's appearance payload,
 *     but `/support/site` is still read for its `responder` — the person the
 *     header names before this visitor has been answered;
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
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [messages, setMessages] = useState<AgniMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [agent, setAgent] = useState<AgniAgent | null>(null);
  const [conversation, setConversation] = useState<AgniConversation | null>(null);
  const [rated, setRated] = useState<number | null>(null);
  const [ratingBusy, setRatingBusy] = useState(false);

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
    /**
     * Every message on screen, by id, with the timestamp the desk gave it. The
     * timestamp is what lets the poll below tell "withdrawn" from "not in this
     * slice" without asking the desk again.
     */
    const seen = new Map<string, string>();
    let socket: WebSocket | null = null;
    let pollTimer: number | null = null;
    let reconnectTimer: number | null = null;
    let typingTimer: number | null = null;
    let typingSentAt = 0;
    let typingSentText = "";
    let unread = 0;
    let live = false;
    let lastBody = "";
    /** Guards for the rating prompt: state is for render, these decide. */
    let ratingSent = 0;
    let ratingInFlight = false;
    let locationRequested = false;
    /**
     * The conversation as of this tick. `actions.current` is built once at
     * mount, so `rate` cannot read React state — it would always see null.
     */
    let latest: AgniConversation | null = null;

    function applyConversation(next: AgniConversation | null) {
      latest = next;
      setConversation(next);
    }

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
      seen.set(message.id, message.created_at);
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (
          !last ||
          Date.parse(last.created_at) <= Date.parse(message.created_at)
        ) {
          return [...prev, message];
        }
        return sortMessages([...prev, message]);
      });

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

    /**
     * The desk owns whether this chat is closed and whether it wants a score;
     * the socket says "something changed", and this is what reads the change.
     */
    async function refreshConversation() {
      let session: AgniSession | null = null;
      try {
        session = await client.resume();
      } catch {
        return;
      }
      if (!session || cancelled) return;
      if (session.conversation) applyConversation(session.conversation);
      const next = session.agent || session.responder || null;
      if (next && next.name) setAgent(next);
    }

    /**
     * Reads the whole thread from the newest page backwards. The desk answers
     * page 1 oldest-first by default, so a single request on a thread longer
     * than 100 messages used to hide everything after the first 100 — including
     * the last days of the conversation.
     */
    async function fetchHistory(): Promise<{
      data: AgniMessage[];
      total: number;
    }> {
      const first = await client.messages(MESSAGE_PAGE_LIMIT, { latest: true });
      const total = first.total;
      const pages = Math.min(
        MAX_HISTORY_PAGES,
        Math.max(1, Math.ceil(total / MESSAGE_PAGE_LIMIT)),
      );
      if (pages <= 1) return { data: sortMessages(first.data), total };
      const rest = await Promise.all(
        Array.from({ length: pages - 1 }, (_, index) =>
          client.messages(MESSAGE_PAGE_LIMIT, {
            latest: true,
            page: index + 2,
          }),
        ),
      );
      const collected = [...first.data];
      const ids = new Set(collected.map((row) => row.id));
      for (const page of rest) {
        for (const row of page.data) {
          if (ids.has(row.id)) continue;
          ids.add(row.id);
          collected.push(row);
        }
      }
      return { data: sortMessages(collected), total };
    }

    async function loadMessages(quiet = false, full = false) {
      /**
       * A tick cannot see a `message.deleted` frame, so the answer is the truth: a
       * message the desk no longer returns was withdrawn while the socket was
       * down. A poll reads the newest window, so only what that window covers
       * may be called deleted: anything older than its first row is below the
       * cut (already loaded or not in this answer). A message newer than the
       * window is covered too — it was held before the request, so the desk
       * would have returned it unless it was withdrawn. Only ids held before
       * the request are candidates.
       */
      const held = new Set(seen.keys());
      const history = full
        ? await fetchHistory()
        : await client.messages(MESSAGE_PAGE_LIMIT, { latest: true });
      const rows = history.data;
      const live = new Set(rows.map((row) => row.id));
      const whole = rows.length >= history.total;
      const oldest =
        rows.length > 0 ? Date.parse(rows[0].created_at) : Number.NaN;

      const gone = new Set<string>();
      for (const id of held) {
        if (live.has(id)) continue;
        if (whole) {
          gone.add(id);
          continue;
        }
        const at = Date.parse(seen.get(id) ?? "");
        if (!Number.isNaN(at) && !Number.isNaN(oldest) && at >= oldest) {
          gone.add(id);
        }
      }
      if (gone.size > 0) {
        setMessages((prev) => prev.filter((message) => !gone.has(message.id)));
        for (const id of gone) seen.delete(id);
      }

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
        // A closed chat is how the rating prompt learns it is time to ask.
        if (payload.kind === "conversation") {
          void refreshConversation();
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
        // Writing reopens a closed chat, so a prompt it was showing is stale.
        if (latest && latest.status === "closed") {
          applyConversation({ ...latest, status: "open" });
        }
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

    async function rate(score: number) {
      const target = latest;
      const id = target?.id;
      if (!id || ratingInFlight || ratingSent > 0) return false;
      ratingInFlight = true;
      setRatingBusy(true);
      try {
        await client.rate(id, score);
        ratingSent = score;
        applyConversation({ ...target, csat_score: score });
        setRated(score);
        return true;
      } catch (cause) {
        fail(cause);
        return false;
      } finally {
        ratingInFlight = false;
        setRatingBusy(false);
      }
    }

    function requestLocation() {
      if (locationRequested) return;
      locationRequested = true;
      if (typeof navigator === "undefined" || !navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (cancelled) return;
          client
            .location(position.coords.latitude, position.coords.longitude)
            .catch(() => {
              // Location is optional; never interrupt the chat.
            });
        },
        () => {},
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
      );
    }

    function admit(session: AgniSession) {
      if (session.token) client.rememberToken(session.token);
      if (session.conversation) applyConversation(session.conversation);
      const operator = session.agent || session.responder || null;
      if (operator && operator.name) setAgent(operator);
      live = true;
      setStarted(true);
      requestLocation();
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
           * `POST /support/session` is an upsert: `custom_data` merges key by key
           * and the desk continues the visitor's newest conversation — an open
           * one first, otherwise the newest resolved one — so this is how a
           * visitor whose conversation predates the profile gets it, without
           * losing the transcript or opening a second chat. Sent at most once
           * per boot, and only when the payload differs from the last one.
           *
           * That "a resolved thread is still yours" rule lives in the desk
           * (`continuing_conversation`, customer_chat/mod.rs, 2026-12-11).
           * Against an older build this POST opens a fresh empty conversation
           * the first time it runs after an agent resolved the chat.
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
        try {
          await loadMessages(true, true);
        } finally {
          // Even a failed load must not leave the FAQ waiting forever.
          if (!cancelled) setHistoryLoaded(true);
        }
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
      if (!live) return;
      client.markRead();
      // Coming back to the tab is when a closed-and-asked-for-score chat is seen.
      void refreshConversation();
    }

    function onGesture() {
      notifier.prime();
    }

    actions.current = {
      send,
      attach,
      rate,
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

    /**
     * The desk's last responder stands in as the face and name until this
     * visitor is answered — a person rather than an icon.
     */
    void client.site().then((site) => {
      if (cancelled || !site) return;
      const operator = site.responder || null;
      if (operator && operator.name) setAgent(operator);
    });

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
  const rate = useCallback(
    (score: number) => actions.current?.rate(score) ?? Promise.resolve(false),
    [],
  );
  const retry = useCallback(() => {
    setMessages([]);
    setStarted(false);
    setHistoryLoaded(false);
    setError(null);
    setAttempt((value) => value + 1);
  }, []);
  const dismissError = useCallback(() => setError(null), []);

  return {
    started,
    historyLoaded,
    messages,
    error,
    uploading,
    sending,
    agent,
    conversation,
    rated,
    ratingBusy,
    send,
    attach,
    typing,
    rate,
    retry,
    dismissError,
  };
}
