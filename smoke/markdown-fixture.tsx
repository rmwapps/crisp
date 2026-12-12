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
      "Halo! Ini contoh **bold**, _italic_, ++underline++, ~~strike~~, dan `inline code`.",
      "",
      "Link: [dokumentasi](https://example.com/docs) dan bare https://example.com",
    ].join("\n"),
  },
  {
    id: "m2",
    author_kind: "agent",
    author: { name: "Rina" },
    created_at: at(8),
    body: `Gambar markdown (remote):\n\n![Danau di pegunungan](${remote})`,
  },
  {
    id: "m3",
    author_kind: "customer",
    created_at: at(7),
    body: `Siap, ini **dari sisi** ++pelanggan++.\n\n![Logo lokal](${local})`,
  },
  {
    id: "m4",
    author_kind: "agent",
    author: { name: "Rina" },
    created_at: at(6),
    body: `Contoh kode:\n\n\`\`\`js\nconst total = items.reduce((a, b) => a + b.harga, 0);\nconsole.log(total);\n\`\`\`\n\nGambar tanpa alt: ![x](${local})`,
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

createRoot(document.getElementById("root")!).render(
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
