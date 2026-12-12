/**
 * Dev-only: screenshot the markdown smoke fixture at a real mobile viewport.
 *
 * Headless Chrome on Windows refuses to lay out narrower than ~500px, so the
 * viewport is emulated over CDP instead of trusting --window-size.
 */
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const CHROME =
  "C:/Users/riski/AppData/Local/ms-playwright/chromium-1259/chrome-win64/chrome.exe";
const URL = "http://localhost:5199/smoke/markdown.html";
const OUT = "smoke/markdown-smoke.png";
const WIDTH = 390;
const HEIGHT = 900;
const DPR = 3;

const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--remote-debugging-port=9333",
    "--window-size=520,900",
    "about:blank",
  ],
  { stdio: "ignore" },
);

async function json(path) {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:9333${path}`);
      if (res.ok) return await res.json();
    } catch {
      /* not up yet */
    }
    await sleep(100);
  }
  throw new Error(`CDP endpoint ${path} never came up`);
}

const targets = await json("/json");
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});

let id = 0;
const pending = new Map();
const waiters = new Map();
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  } else if (msg.method && waiters.has(msg.method)) {
    const list = waiters.get(msg.method);
    waiters.delete(msg.method);
    for (const resolve of list) resolve(msg.params);
  }
};

const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const messageId = ++id;
    pending.set(messageId, { resolve, reject });
    ws.send(JSON.stringify({ id: messageId, method, params }));
  });

const once = (method) =>
  new Promise((resolve) => {
    const list = waiters.get(method) || [];
    list.push(resolve);
    waiters.set(method, list);
  });

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width: WIDTH,
  height: HEIGHT,
  deviceScaleFactor: DPR,
  mobile: true,
});

const loaded = once("Page.loadEventFired");
await send("Page.navigate", { url: URL });
await loaded;
await sleep(3000); // React paint + remote image

const probe = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    const vw = window.innerWidth;
    const out = (el) => {
      const r = el.getBoundingClientRect();
      return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width) };
    };
    const bubbles = [...document.querySelectorAll(".bubble")].map(out);
    const thread = document.querySelector(".thread");
    return {
      viewport: vw,
      docScrollWidth: document.documentElement.scrollWidth,
      overflow: document.documentElement.scrollWidth > vw,
      images: [...document.querySelectorAll(".bubble img")].map((img) => ({
        natural: [img.naturalWidth, img.naturalHeight],
        rendered: out(img),
        complete: img.complete,
      })),
      bubbles,
      mono: ["pre.msg-code", "code.msg-inline-code"].map((sel) => {
        const el = document.querySelector(sel);
        if (!el) return { sel, missing: true };
        const cs = getComputedStyle(el);
        return {
          sel,
          text: el.textContent.slice(0, 24),
          family: cs.fontFamily,
          isMono: /mono|Menlo|Consolas|Courier|Mono/.test(cs.fontFamily),
        };
      }),
      blocks: {
        headings: [...document.querySelectorAll(".bubble .msg-h")].map((el) => el.className),
        listItems: document.querySelectorAll(".bubble .msg-list li").length,
        quote: document.querySelector(".bubble .msg-quote")?.textContent ?? null,
        rule: document.querySelectorAll(".bubble .msg-hr").length,
      },
      threadScroll: thread ? [thread.scrollHeight, thread.clientHeight] : null,
    };
  })()`,
});

console.log(JSON.stringify(probe.result.value, null, 1));

const metrics = await send("Page.getLayoutMetrics");
const pageHeight = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: "document.documentElement.scrollHeight",
});
const width = Math.min(metrics.cssContentSize.width, WIDTH);
const height = Math.max(metrics.cssContentSize.height, pageHeight.result.value);
const shot = await send("Page.captureScreenshot", {
  format: "png",
  captureBeyondViewport: true,
  clip: { x: 0, y: 0, width, height, scale: 1 },
});
writeFileSync(OUT, Buffer.from(shot.data, "base64"));
console.log(`wrote ${OUT} (${width}x${height} css @${DPR}x)`);

ws.close();
chrome.kill();
