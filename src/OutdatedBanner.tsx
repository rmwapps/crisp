import { useEffect, useMemo, useRef, useState } from "react";
import { BRAND_APK_NAME, BRAND_PLAY_STORE, type BrandKey } from "./brand";

const DISMISS_KEY = "outdated-banner-dismissed";

/**
 * This build ships to visitors who still run an app package whose Play Store
 * listing was retired. The notice is deliberately *not* a gate: the chat runs
 * on Agni now and keeps working, so the banner only says the package is out of
 * date, tells the visitor to remove it, and links to the new one. It can be
 * dismissed for the session — the next open shows it again — because a warning
 * a visitor cannot get past is a wall.
 *
 * "Paket" is avoided in the copy: in Indonesian it reads as a data bundle more
 * readily than as an app package.
 *
 * The strip publishes its own height as `--outdated-h`, so floats that pin
 * themselves to the top of the viewport (the dev inspector's toggle) can drop
 * below it instead of printing over the copy.
 */
export function OutdatedBanner({ brand }: { brand: BrandKey }) {
  const [dismissed, setDismissed] = useState(false);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    try {
      setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      /* Private mode without storage: the banner simply stays. */
    }
  }, []);

  useEffect(() => {
    const el = ref.current;
    const root = document.documentElement;
    if (!el) {
      root.style.removeProperty("--outdated-h");
      return;
    }
    const publish = () =>
      root.style.setProperty("--outdated-h", `${el.offsetHeight}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--outdated-h");
    };
  }, [dismissed]);

  if (dismissed) return null;

  const appName = BRAND_APK_NAME[brand];
  /**
   * The APK's `newbrowser=ok` marker rides on the href, and the anchor is
   * marked `data-native-link` so `useLinkInterceptor` leaves it to the browser:
   * a plain tap then opens a real new tab, which is not something a blocked
   * popup can take away.
   */
  const listing = useMemo(() => {
    const url = new URL(BRAND_PLAY_STORE[brand]);
    url.searchParams.set("newbrowser", "ok");
    return url.toString();
  }, [brand]);

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* Nothing to remember; the current view is enough. */
    }
  };

  return (
    <aside className="outdated" role="status" ref={ref}>
      <p className="outdated-text">
        <strong>Aplikasi {appName} kakak masih versi lama.</strong> Versi ini
        tidak lagi diperbarui — hapus aplikasi ini dan pasang versi terbaru
        dari{" "}
        <a
          href={listing}
          target="_blank"
          rel="noopener noreferrer"
          data-native-link=""
        >
          Play Store
        </a>
        .
      </p>
      <button
        type="button"
        className="outdated-dismiss"
        aria-label="Tutup peringatan"
        onClick={dismiss}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </aside>
  );
}
