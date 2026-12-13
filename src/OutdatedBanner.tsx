import { useEffect, useState } from "react";
import { BRAND_APK_NAME, type BrandKey } from "./brand";

const PLAY_STORE_SEARCH = (appName: string) =>
  `https://play.google.com/store/search?q=${encodeURIComponent(appName)}&c=apps`;

const DISMISS_KEY = "outdated-banner-dismissed";

/**
 * This build ships to visitors who still run an app package whose Play Store
 * listing was retired. The notice is deliberately *not* a gate: the chat runs
 * on Agni now and keeps working, so the banner only says the package is old and
 * links to the new one. It can be dismissed for the session — the next open
 * shows it again — because a warning a visitor cannot get past is a wall.
 */
export function OutdatedBanner({ brand }: { brand: BrandKey }) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      /* Private mode without storage: the banner simply stays. */
    }
  }, []);

  if (dismissed) return null;

  const appName = BRAND_APK_NAME[brand];

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* Nothing to remember; the current view is enough. */
    }
  };

  return (
    <aside className="outdated" role="status">
      <p className="outdated-text">
        <strong>Aplikasi {appName} Anda sudah kedaluwarsa.</strong> Chat tetap
        bisa dipakai, tapi versi ini tidak lagi diperbarui — pasang paket
        terbaru dari{" "}
        <a
          href={PLAY_STORE_SEARCH(appName)}
          target="_blank"
          rel="noopener noreferrer"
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
