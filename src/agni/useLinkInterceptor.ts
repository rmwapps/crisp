import { useEffect } from "react";

/**
 * The APK shows this page in a WebView, where a plain link would navigate away
 * from the conversation. Every http(s) link inside a bubble is opened in the
 * device browser instead; `newbrowser=ok` is the APK's marker for that path.
 *
 * Blob URLs (attachments) are opened the same way, except file downloads, which
 * keep their `download` attribute.
 *
 * An anchor marked `data-native-link` is left alone: it carries its own
 * `newbrowser=ok` and `target="_blank"`, so the browser opens the tab as a
 * normal link. That is the path that survives a browser with popups blocked —
 * `window.open` gets refused there, and a refused popup is an unclickable link.
 *
 * Even so, `window.open` is not guaranteed to produce a window: a WebView
 * without `onCreateWindow`, and a sandboxed frame without `allow-popups`, both
 * hand back null and drop the tab on the floor. When that happens the URL is
 * navigated to in place instead — the `newbrowser=ok` marker is what the APK's
 * host watches for, so the chat is not left behind.
 */
export function useLinkInterceptor(): void {
  useEffect(() => {
    /** A blocked popup is a lost tab; fall back to a plain navigation. */
    const open = (url: string) => {
      let opened: Window | null = null;
      try {
        opened = window.open(url, "_blank");
      } catch {
        opened = null;
      }
      if (!opened || opened.closed) window.location.assign(url);
    };

    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      const href = anchor.getAttribute("href") || "";
      if (!href || href.startsWith("#") || href.startsWith("javascript:")) {
        return;
      }
      if (anchor.hasAttribute("download")) return;
      /** Self-managed link (see the note above): let the browser do it. */
      if (anchor.hasAttribute("data-native-link")) return;

      let absolute: URL | null = null;
      try {
        absolute = new URL(href, window.location.href);
      } catch {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      if (absolute.protocol === "http:" || absolute.protocol === "https:") {
        absolute.searchParams.set("newbrowser", "ok");
        open(absolute.toString());
        return;
      }

      open(absolute.toString());
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
}
