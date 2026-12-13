export type BrandKey =
  | "rmwapps"
  | "zonaloket"
  | "loketkuota"
  | "rmwindonesia"
  | "inframobile"
  | "rumahpulsa"
  | "talentamobile"
  | "affmobile";

export const BRAND_THEMES: Record<BrandKey, Record<string, string>> = {
  rmwapps: {
    "50": "229,246,253",
    "100": "204,236,252",
    "200": "153,215,247",
    "300": "102,194,242",
    "400": "51,171,225",
    "500": "0,148,208",
    "600": "0,126,177",
    "700": "0,104,146",
    "800": "0,82,115",
    "900": "0,60,84",
  },
  zonaloket: {
    "50": "254,226,226",
    "100": "252,202,202",
    "200": "249,150,150",
    "300": "246,99,99",
    "400": "227,59,49",
    "500": "208,19,0",
    "600": "177,16,0",
    "700": "146,13,0",
    "800": "115,10,0",
    "900": "84,7,0",
  },
  loketkuota: {
    "50": "229,247,254",
    "100": "204,239,253",
    "200": "153,222,250",
    "300": "102,205,248",
    "400": "51,185,245",
    "500": "0,189,242",
    "600": "0,161,206",
    "700": "0,133,170",
    "800": "0,105,134",
    "900": "0,77,98",
  },
  rmwindonesia: {
    "50": "245,234,255",
    "100": "235,214,255",
    "200": "215,173,255",
    "300": "195,132,255",
    "400": "175,91,255",
    "500": "139,42,255",
    "600": "118,36,217",
    "700": "97,30,179",
    "800": "76,24,141",
    "900": "55,18,103",
  },
  inframobile: {
    "50": "232,238,255",
    "100": "207,218,255",
    "200": "156,178,255",
    "300": "105,137,255",
    "400": "54,96,255",
    "500": "12,74,255",
    "600": "10,63,217",
    "700": "8,52,179",
    "800": "6,41,141",
    "900": "4,30,103",
  },
  rumahpulsa: {
    "50": "254,226,226",
    "100": "252,202,202",
    "200": "249,150,150",
    "300": "246,99,99",
    "400": "227,59,49",
    "500": "208,19,0",
    "600": "177,16,0",
    "700": "146,13,0",
    "800": "115,10,0",
    "900": "84,7,0",
  },
  talentamobile: {
    "50": "254,230,239",
    "100": "253,204,220",
    "200": "250,153,181",
    "300": "247,102,142",
    "400": "234,56,106",
    "500": "223,14,92",
    "600": "190,12,78",
    "700": "158,10,65",
    "800": "125,8,52",
    "900": "93,6,39",
  },
  affmobile: {
    "50": "254,230,229",
    "100": "253,204,202",
    "200": "250,153,150",
    "300": "247,99,96",
    "400": "226,57,49",
    "500": "207,19,0",
    "600": "176,16,0",
    "700": "145,13,0",
    "800": "114,10,0",
    "900": "83,7,0",
  },
};

/** APK display name for each brand */
export const BRAND_APK_NAME: Record<BrandKey, string> = {
  rmwapps: "RMW Apps",
  zonaloket: "Zona Loket Kuota",
  rmwindonesia: "RMW Indonesia",
  loketkuota: "Loket Kuota",
  inframobile: "Infra Mobile",
  rumahpulsa: "Rumah Pulsa",
  talentamobile: "Talenta Mobile",
  affmobile: "AFF Mobile",
};

/**
 * The brand's Play Store listing.
 *
 * Exact package ids, not a search URL: a search puts competitors' apps next to
 * ours and leaves the visitor to pick. Every id is under `com.otoreport.*`, and
 * the suffix is not derivable from the brand key, so it is spelled out.
 *
 * `rmwindonesia` answers 404 today: the listing is hidden on Play's side, not
 * gone. Keep the exact id — a hidden listing comes back, and the visitor should
 * land on it rather than on the publisher's app list or a search page.
 */
export const BRAND_PLAY_STORE: Record<BrandKey, string> = {
  rmwapps:
    "https://play.google.com/store/apps/details?id=com.otoreport.myrmwapps",
  zonaloket:
    "https://play.google.com/store/apps/details?id=com.otoreport.zonaloketkuotaapk",
  loketkuota:
    "https://play.google.com/store/apps/details?id=com.otoreport.loketkuotaapp",
  rmwindonesia:
    "https://play.google.com/store/apps/details?id=com.otoreport.rmwindonesiaapk",
  inframobile:
    "https://play.google.com/store/apps/details?id=com.otoreport.appinframobile",
  rumahpulsa:
    "https://play.google.com/store/apps/details?id=com.otoreport.rumahpulsaapp",
  talentamobile:
    "https://play.google.com/store/apps/details?id=com.otoreport.talentapulsaapk",
  affmobile:
    "https://play.google.com/store/apps/details?id=com.otoreport.affmobile",
};

/** Primary hex color for each brand (used for spinner, etc.) */
export const BRAND_PRIMARY_HEX: Record<BrandKey, string> = {
  rmwapps: "#0094d0",
  zonaloket: "#d01300",
  loketkuota: "#00bdf2",
  rmwindonesia: "#8b2aff",
  inframobile: "#0c4aff",
  rumahpulsa: "#d01300",
  talentamobile: "#df0e5c",
  affmobile: "#cf1300",
};

export function detectBrand(): BrandKey {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get("brand") as BrandKey | null;
  if (fromQuery && fromQuery in BRAND_THEMES) return fromQuery;

  const segment = window.location.pathname
    .split("/")
    .filter(Boolean)[0]
    ?.toLowerCase() as BrandKey | undefined;
  if (segment && segment in BRAND_THEMES) return segment;

  return "rmwapps";
}

export function setFavicon(brand: BrandKey): void {
  const existing = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (existing) {
    existing.href = `/${brand}.png`;
  } else {
    const link = document.createElement("link");
    link.rel = "icon";
    link.href = `/${brand}.png`;
    document.head.appendChild(link);
  }
}

// ═══════════════════════════════════════════════════════════
//  Chat theme
// ═══════════════════════════════════════════════════════════

/** `"0,148,208"` → `"#0094d0"` */
function tripletToHex(triplet: string): string {
  const [r, g, b] = triplet.split(",").map((value) => Number(value.trim()));
  const hex = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, "0");
  return `#${hex(r ?? 0)}${hex(g ?? 0)}${hex(b ?? 0)}`;
}

function luminance(hex: string): number {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((offset) => {
    const raw = parseInt(value.slice(offset, offset + 2), 16) / 255;
    return raw <= 0.04045 ? raw / 12.92 : ((raw + 0.055) / 1.055) ** 2.4;
  });
  return (
    0.2126 * (channels[0] ?? 0) +
    0.7152 * (channels[1] ?? 0) +
    0.0722 * (channels[2] ?? 0)
  );
}

/** WCAG contrast ratio against white. */
function contrastOnWhite(hex: string): number {
  return 1.05 / (luminance(hex) + 0.05);
}

/**
 * Two accents per brand:
 *   - `accent` is the darkest-first step of the ramp whose white text still
 *     clears WCAG AA (4.5:1), so bubbles and the header stay readable even for
 *     the very light ramps (loketkuota's cyan needs its 800 step);
 *   - `bright` keeps the untouched 500 for focus rings and hairlines, where no
 *     text sits on top.
 */
export function brandAccents(brand: BrandKey): {
  accent: string;
  bright: string;
} {
  const ramp = BRAND_THEMES[brand];
  const bright = tripletToHex(ramp["500"] ?? ramp["600"]!);
  for (const step of ["500", "600", "700", "800", "900"]) {
    const triplet = ramp[step];
    if (!triplet) continue;
    const hex = tripletToHex(triplet);
    if (contrastOnWhite(hex) >= 4.5) return { accent: hex, bright };
  }
  return { accent: tripletToHex(ramp["900"]!), bright };
}

/** Push the brand palette onto :root for the global stylesheet. */
export function applyBrandTheme(brand: BrandKey): void {
  const { accent, bright } = brandAccents(brand);
  const style = document.documentElement.style;
  style.setProperty("--accent", accent);
  style.setProperty("--accent-bright", bright);

  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (meta) meta.content = accent;

  setFavicon(brand);
}
