import { useEffect } from "react";

/**
 * The APK shows this page in a WebView, where a plain link would navigate away
 * from the conversation. Every http(s) link inside a bubble is opened in the
 * device browser instead; `newbrowser=ok` is the APK's marker for that path.
 *
 * Blob URLs (attachments) are opened the same way, except file downloads, which
 * keep their `download` attribute.
 */
export function useLinkInterceptor(): void {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      const href = anchor.getAttribute("href") || "";
      if (!href || href.startsWith("#") || href.startsWith("javascript:")) {
        return;
      }
      if (anchor.hasAttribute("download")) return;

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
        window.open(absolute.toString(), "_blank");
        return;
      }

      window.open(absolute.toString(), "_blank");
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
}
