import { AGNI_API, AGNI_WEBSITE_ID } from "./config";

// ═══════════════════════════════════════════════════════════
//  Wire types (same shapes Agni's hosted page uses)
// ═══════════════════════════════════════════════════════════

export interface AgniAttachment {
  id: string;
  url: string;
  kind: string;
  file_name?: string | null;
}

export interface AgniMessage {
  id: string;
  body?: string | null;
  author_kind?: string | null;
  author?: { name?: string | null } | null;
  created_at: string;
  attachments?: AgniAttachment[] | null;
}

/**
 * One page of the transcript, oldest first.
 *
 * `total` is how much the desk still holds before `limit` cuts the page, which
 * is what tells a reader whether the page it got is the whole thread or only the
 * oldest of it.
 */
export interface AgniMessagePage {
  data: AgniMessage[];
  total: number;
}

/**
 * `latest` asks for the newest window of the thread (oldest first inside the
 * page); `before` then pages backwards through older history. Without `latest`
 * the desk answers the oldest window, which is what long threads must not load
 * on boot.
 */
export interface MessagePageOptions {
  before?: string;
  latest?: boolean;
  page?: number;
}

/** The operator behind a reply: what the header shows instead of a logo. */
export interface AgniAgent {
  id?: string | null;
  name?: string | null;
  /** A path on the desk's origin, e.g. `/api/v1/support/responder/<id>/avatar`. */
  avatar_url?: string | null;
}

/** Only the fields the widget needs; the desk owns the rest of the record. */
export interface AgniConversation {
  id?: string | null;
  /** `"open"` | `"closed"` on the desk; compared as a string on purpose. */
  status?: string | null;
  /** True when this website collects a score on close. */
  csat_enabled?: boolean | null;
  csat_score?: number | null;
}

export interface AgniSession {
  token?: string | null;
  conversation?: AgniConversation | null;
  customer?: { name?: string | null } | null;
  /** Who answered last; `responder` is the desk-wide stand-in. */
  agent?: AgniAgent | null;
  responder?: AgniAgent | null;
}

/** `GET /support/site` — the public slice of a website's branding. */
export interface AgniSite {
  name?: string | null;
  language?: string | null;
  responder?: AgniAgent | null;
  appearance?: {
    chatbox?: {
      title?: string | null;
      subtitle?: string | null;
      placeholder?: string | null;
      accent?: string | null;
      background?: string | null;
    } | null;
    launcher?: { icon_url?: string | null } | null;
  } | null;
}

/**
 * What we last asked Agni to store for this brand.
 *
 * `POST /support/session` is an upsert: `custom_data` merges key by key and the
 * desk continues the visitor's newest conversation (an open one first, else the
 * newest resolved one, which writing reopens), so a second POST is how new desk
 * data is applied. Each POST still mints a session and writes an audit row, so
 * it is only worth sending when something actually changed.
 */
export interface SentSnapshot {
  name: string;
  phone: string;
  customData: Record<string, unknown>;
}

/**
 * True when `next` says something the desk does not have yet.
 *
 * Only `next`'s keys matter: the server merges, so a key we stop sending is
 * not a reason to POST again. A missing profile must therefore cost nothing.
 */
export function needsRenewal(
  previous: SentSnapshot | null,
  next: SentSnapshot,
): boolean {
  if (!previous) return true;
  if (previous.name !== next.name) return true;
  for (const [key, value] of Object.entries(next.customData)) {
    if (JSON.stringify(previous.customData[key]) !== JSON.stringify(value)) {
      return true;
    }
  }
  return false;
}

export interface SessionInput {
  /** Omitted when the Authorization header failed to decrypt. */
  name?: string | null;
  phone: string;
  email?: string | null;
  avatar?: string | null;
  customData?: Record<string, unknown>;
  visitor: string;
}

interface RequestInit {
  method?: string;
  body?: unknown;
}

export interface AgniClient {
  readonly websiteId: string;
  readonly visitorKey: string;
  apiOrigin(): string;
  visitorId(): string;
  token(): string;
  rememberToken(value: string): void;
  /** Last payload we sent, or null on a first visit. */
  sent(): SentSnapshot | null;
  rememberSent(snapshot: SentSnapshot): void;
  request<T>(path: string, init?: RequestInit): Promise<T>;
  /** Resolve a desk-relative asset path against the API origin. */
  absoluteURL(path: string): string;
  site(): Promise<AgniSite | null>;
  resume(): Promise<AgniSession | null>;
  start(input: SessionInput): Promise<AgniSession>;
  messages(limit?: number, options?: MessagePageOptions): Promise<AgniMessagePage>;
  send(body: string, attachmentIds: string[]): Promise<AgniMessage>;
  markRead(): void;
  location(latitude: number, longitude: number): Promise<void>;
  rate(conversationId: string, score: number): Promise<void>;
  upload(file: Blob, name: string): Promise<string | null>;
  attachmentURL(attachment: AgniAttachment): Promise<string>;
  socketURL(): string;
}

// ═══════════════════════════════════════════════════════════
//  localStorage — private mode keeps the session for the tab
// ═══════════════════════════════════════════════════════════

function readStore(key: string): string {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function writeStore(key: string, value: string): void {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* the session lasts as long as the tab */
  }
}

function hex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++)
    out += bytes[i]!.toString(16).padStart(2, "0");
  return out;
}

// ═══════════════════════════════════════════════════════════
//  Client
// ═══════════════════════════════════════════════════════════

/**
 * Storage keys carry the brand: the eight brands share one origin, and a
 * visitor on rmwapps must not resume a zonaloket conversation.
 */
export function createClient(brand: string): AgniClient {
  const api = AGNI_API.replace(/\/$/, "");
  const visitorKey = `agni_visitor_${AGNI_WEBSITE_ID}_${brand}`;
  const tokenKey = `agni_token_${AGNI_WEBSITE_ID}_${brand}`;
  const sentKey = `agni_sent_${AGNI_WEBSITE_ID}_${brand}`;
  const blobs = new Map<string, string>();

  const apiOrigin = (): string => {
    try {
      return new URL(api, window.location.href).origin;
    } catch {
      return window.location.origin;
    }
  };

  function token(): string {
    return readStore(tokenKey);
  }

  function visitorId(): string {
    const saved = readStore(visitorKey);
    if (saved.length >= 16) return saved;
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const id = hex(bytes);
    writeStore(visitorKey, id);
    return id;
  }

  function request<T>(path: string, init?: RequestInit): Promise<T> {
    const headers: Record<string, string> = { Accept: "application/json" };
    const body = init?.body ?? null;
    if (body !== null) headers["Content-Type"] = "application/json";
    const bearer = token();
    if (bearer) headers.Authorization = `Bearer ${bearer}`;

    return fetch(api + path, {
      method: init?.method || "GET",
      headers,
      body: body === null ? undefined : JSON.stringify(body),
    }).then((response) =>
      response
        .json()
        .catch(() => null)
        .then((payload) => {
          if (!response.ok) {
            const message =
              (payload && payload.error && payload.error.message) ||
              `Request failed (${response.status})`;
            throw new Error(message);
          }
          return payload as T;
        }),
    );
  }

  return {
    websiteId: AGNI_WEBSITE_ID,
    visitorKey,
    apiOrigin,
    visitorId,
    token,
    rememberToken: (value: string) => writeStore(tokenKey, value),

    sent() {
      const raw = readStore(sentKey);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw) as SentSnapshot;
        if (!parsed || typeof parsed.name !== "string") return null;
        return {
          name: parsed.name,
          phone: typeof parsed.phone === "string" ? parsed.phone : "",
          customData: parsed.customData ?? {},
        };
      } catch {
        return null;
      }
    },

    rememberSent: (snapshot: SentSnapshot) => writeStore(sentKey, JSON.stringify(snapshot)),

    request,

    absoluteURL(path) {
      const raw = (path || "").trim();
      if (!raw) return "";
      if (/^(https?:|data:|blob:)/i.test(raw)) return raw;
      try {
        return new URL(raw, api + "/").href;
      } catch {
        return raw;
      }
    },

    /**
     * The public branding payload. It carries the desk's last responder, which
     * is who the header names before this visitor has been answered.
     */
    site() {
      return request<AgniSite>(
        `/support/site?website_id=${encodeURIComponent(AGNI_WEBSITE_ID)}`,
      ).catch(() => null);
    },

    resume() {
      const id = visitorId();
      const query = id ? `?visitor=${encodeURIComponent(id)}` : "";
      return request<AgniSession>(`/support/session${query}`).then((session) =>
        session && session.conversation ? session : null,
      );
    },

    start(input) {
      const body: Record<string, unknown> = {
        phone_number: input.phone,
        email: input.email ?? null,
        avatar: input.avatar ?? null,
        custom_data: input.customData ?? {},
        website_id: AGNI_WEBSITE_ID,
        visitor: input.visitor || null,
      };
      // A missing name is not the same as an empty one: Agni then keeps its own
      // "Visitor" instead of a fabricated identity.
      if (input.name) body.name = input.name;
      return request<AgniSession>("/support/session", {
        method: "POST",
        body,
      });
    },

    messages(limit = 100, options) {
      const query = new URLSearchParams({ limit: String(limit) });
      if (options?.latest) query.set("latest", "1");
      if (options?.page && options.page > 1) query.set("page", String(options.page));
      if (options?.before) query.set("before", options.before);
      return request<{
        data?: AgniMessage[];
        page?: { total?: number } | null;
      }>(`/support/messages?${query.toString()}`).then((page) => {
        const data = (page && page.data) || [];
        const total =
          page && page.page && typeof page.page.total === "number"
            ? page.page.total
            : data.length;
        return { data, total };
      });
    },

    rate(conversationId, score) {
      return request<unknown>("/support/csat", {
        method: "POST",
        body: { conversation_id: conversationId, score },
      }).then(() => undefined);
    },

    send(body, attachmentIds) {
      return request<AgniMessage>("/support/messages", {
        method: "POST",
        body: { body, attachment_ids: attachmentIds },
      });
    },

    markRead() {
      request("/support/read", { method: "POST", body: {} }).catch(() => {});
    },

    /**
     * The desk stores the browser GPS coordinates on the customer record and
     * also records the request IP from the headers on this authenticated call.
     */
    location(latitude, longitude) {
      return request<unknown>("/support/location", {
        method: "PUT",
        body: { latitude, longitude },
      }).then(() => undefined);
    },

    upload(file, name) {
      const form = new FormData();
      form.append("file", file, name);
      const headers: Record<string, string> = { Accept: "application/json" };
      const bearer = token();
      if (bearer) headers.Authorization = `Bearer ${bearer}`;

      return fetch(`${api}/support/attachments`, {
        method: "POST",
        headers,
        body: form,
      }).then((response) =>
        response
          .json()
          .catch(() => null)
          .then((payload) => {
            if (!response.ok) {
              const message =
                (payload && payload.error && payload.error.message) ||
                "Upload failed.";
              throw new Error(message);
            }
            return (payload && (payload.id as string)) || null;
          }),
      );
    },

    /**
     * An <img>/<audio> tag cannot carry an Authorization header on a foreign
     * origin, so the file is fetched with the token and shown as a blob URL.
     */
    attachmentURL(attachment) {
      const cached = blobs.get(attachment.id);
      if (cached) return Promise.resolve(cached);

      const absolute =
        attachment.url.charAt(0) === "/"
          ? apiOrigin() + attachment.url
          : attachment.url;
      const headers: Record<string, string> = { Accept: "*/*" };
      const bearer = token();
      if (bearer) headers.Authorization = `Bearer ${bearer}`;

      return fetch(absolute, { headers })
        .then((response) => {
          if (!response.ok) throw new Error("Attachment unavailable.");
          return response.blob();
        })
        .then((blob) => {
          const url = URL.createObjectURL(blob);
          blobs.set(attachment.id, url);
          return url;
        });
    },

    socketURL() {
      let parsed: URL;
      try {
        parsed = new URL(api, window.location.href);
      } catch {
        return "";
      }
      const proto = parsed.protocol === "https:" ? "wss" : "ws";
      return `${proto}://${parsed.host}${parsed.pathname.replace(/\/$/, "")}/support/ws`;
    },
  };
}

/** A stable stand-in when the host page has no phone number to give us. */
export function fallbackPhone(id: string): string {
  let digits = "9";
  for (let i = 0; i < 15 && i < id.length; i += 1)
    digits += parseInt(id.charAt(i), 16) % 10;
  return digits;
}

/**
 * Agni's own widget names anonymous visitors `Visitor 6628`. Same convention,
 * derived from the visitor id so the suffix matches the phone's tail.
 */
export function visitorTag(id: string): string {
  const seed = parseInt(id.slice(0, 6) || "0", 16);
  return String(seed % 10_000).padStart(4, "0");
}
