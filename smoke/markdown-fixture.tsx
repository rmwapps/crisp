/**
 * Dev-only smoke fixture: mounts the real <Thread> with a stubbed desk and
 * a handful of markdown-heavy replies, so the bubble rendering can be
 * screenshotted without a live conversation. Not part of the app build.
 */
import { createRoot } from "react-dom/client";
import "../src/index.css";
import { Thread } from "../src/components/Thread";
import type { AgniClient, AgniMessage } from "../src/agni/api";
import type { Chat } from "../src/agni/useChat";

const remote =
  "https://fastly.picsum.photos/id/1015/600/400.jpg?hmac=tPonaXlfk6h4b60UAWLppeEvDelLS838XzWucEdHk5o";
const local = `${window.location.origin}/loketkuota.png`;

const now = Date.now();
const at = (minutesAgo: number) =>
  new Date(now - minutesAgo * 60_000).toISOString();

const messages: AgniMessage[] = [
  {
    id: "m1",
    author_kind: "agent",
    author: { name: "Rina" },
    created_at: at(9),
    body: [
      "Halo! **bold**, *italic*, ***bold italic***, ~~strike~~, dan `inline code`.",
      "",
      "Link: [dokumentasi](https://example.com/docs) dan https://example.com",
    ].join("\n"),
  },
  {
    id: "m2",
    author_kind: "agent",
    author: { name: "Rina" },
    created_at: at(8),
    body: [
      "### Cara cek saldo",
      "",
      "1. Buka aplikasi",
      "2. Pilih menu **Saldo**",
      "3. Saldo tampil di atas",
      "",
      "> Saldo diperbarui tiap 5 menit.",
    ].join("\n"),
  },
  {
    id: "m3",
    author_kind: "customer",
    created_at: at(7),
    body: [
      "Siap, ini *dari sisi* **pelanggan**.",
      "",
      `![Logo lokal](${local})`,
    ].join("\n"),
  },
  {
    id: "m4",
    author_kind: "agent",
    author: { name: "Rina" },
    created_at: at(6),
    body: [
      "Contoh kode:",
      "",
      "```js",
      "const total = items.reduce((a, b) => a + b.harga, 0);",
      "```",
      "",
      "---",
      "",
      "- \\*literal\\* tetap literal",
      "- 5 * 2 * 3 tidak jadi bold",
      "",
      `![Danau di pegunungan](${remote})`,
    ].join("\n"),
  },
];

const client = {
  attachmentURL: async () => "",
} as unknown as AgniClient;

const chat: Chat = {
  started: true,
  historyLoaded: true,
  messages,
  error: null,
  uploading: false,
  sending: false,
  agent: null,
  conversation: null,
  rated: null,
  ratingBusy: false,
  send: async () => true,
  attach: async () => true,
  typing: () => {},
  rate: async () => true,
  retry: () => {},
  dismissError: () => {},
};

// The app pins html/body/#root to 100% so the thread scrolls under the
// composer. Here the transcript must grow instead, or the screenshot would
// clip whatever fell below the fold. Inline styles beat the imported sheet.
document.documentElement.style.height = "auto";
document.body.style.height = "auto";
const rootElement = document.getElementById("root")!;
rootElement.style.height = "auto";

createRoot(rootElement).render(
  <div className="smoke-shell">
    <Thread
      client={client}
      chat={chat}
      faqOpen={false}
      onFaqInteract={() => {}}
      greeting="Halo"
      intro="Smoke test markdown"
      retryLabel="Coba lagi"
    />
  </div>,
);
