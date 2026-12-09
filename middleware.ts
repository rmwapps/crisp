import { decryptAuthorization } from "./src/decrypt";
import {
  RESELLER_ENDPOINT,
  RESELLER_TRANSACTIONS_ENDPOINT,
  TRANSACTION_LIMIT,
  pickProfile,
  pickTransactions,
  type ResellerProfile,
  type ResellerRow,
} from "./src/reseller";

type BrandKey =
  | "rmwapps"
  | "zonaloket"
  | "loketkuota"
  | "rmwindonesia"
  | "inframobile"
  | "rumahpulsa"
  | "talentamobile"
  | "affmobile";

const BRAND_KEYS: BrandKey[] = [
  "rmwapps",
  "zonaloket",
  "loketkuota",
  "rmwindonesia",
  "inframobile",
  "rumahpulsa",
  "talentamobile",
  "affmobile",
];

const ASSET_EXTENSIONS = new Set([
  ".css",
  ".js",
  ".mjs",
  ".ts",
  ".tsx",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".ico",
  ".map",
  ".json",
  ".txt",
  ".xml",
  ".woff",
  ".woff2",
]);

function detectBrand(url: URL): BrandKey {
  const fromQuery = url.searchParams.get("brand")?.toLowerCase();
  if (fromQuery && BRAND_KEYS.includes(fromQuery as BrandKey)) {
    return fromQuery as BrandKey;
  }

  const segment = url.pathname.split("/").filter(Boolean)[0]?.toLowerCase();
  if (segment && BRAND_KEYS.includes(segment as BrandKey)) {
    return segment as BrandKey;
  }

  return "rmwapps";
}

function isDocumentRequest(url: URL): boolean {
  const pathname = url.pathname.toLowerCase();
  if (pathname === "/" || pathname.endsWith(".html")) return true;

  const lastSegment = pathname.split("/").pop() || "";
  const dotIndex = lastSegment.lastIndexOf(".");
  if (dotIndex >= 0) {
    const ext = lastSegment.slice(dotIndex);
    if (ASSET_EXTENSIONS.has(ext)) return false;
  }

  return true;
}

function readBrandConfig(brand: BrandKey) {
  const envBrand = brand.toUpperCase();
  const privateKeyEnvName = `CRISP_PRIVATE_KEY_BLOB_${envBrand}`;
  const privateKeyBlob = process.env[privateKeyEnvName] || "";

  return {
    brand,
    injectedByMiddleware: true,
    privateKeyEnvName,
    hasPrivateKeyBlob: privateKeyBlob.length > 0,
    privateKeyBlob,
  };
}

// ═══════════════════════════════════════════════════════════
//  /api/reseller — reseller profile for the customer desk
// ═══════════════════════════════════════════════════════════
//
// The reseller API needs a bearer key, so the lookup stays here and the key
// never reaches the browser. The endpoint is NOT an open proxy: the caller has
// to present the same signed Authorization token the APK already sends, we
// decrypt it, and the code we look up is the one inside the token — a `?kode=`
// in the request is ignored. Otherwise `APPS0119`, `APPS0120`, … could be
// enumerated for other resellers' balances.

const RESELLER_ORIGIN =
  process.env.RESELLER_API_ORIGIN || "https://help.relasimitra.com";
const RESELLER_PATH = "/api/v1/reseller_api/public/reseller";

/** Resellers rarely change tier mid-conversation; one upstream call per code. */
const PROFILE_TTL_MS = 120_000;
const profileCache = new Map<
  string,
  { storedAt: number; profile: ResellerProfile }
>();

function json(
  payload: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      // Same-origin only: no CORS headers, so a foreign page cannot read it.
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
      ...headers,
    },
  });
}

/** `Bearer x` and `x` are both accepted in the env var. */
function asBearer(key: string): string {
  return /^bearer\s/i.test(key) ? key : `Bearer ${key}`;
}

async function fetchReseller(kode: string): Promise<ResellerProfile | null> {
  const key = (process.env.RESELLER_API_KEY || "").trim();
  const target = `${RESELLER_ORIGIN}${RESELLER_PATH}/${encodeURIComponent(kode)}`;
  const response = await fetch(target, {
    headers: { Accept: "application/json", "x-reseller-api-key": asBearer(key) },
  });
  if (!response.ok) return null;

  const payload = (await response.json().catch(() => null)) as {
    reseller?: ResellerRow;
  } | null;
  const row = payload && payload.reseller;
  if (!row) return null;

  // The row is whitelisted field by field before it leaves the server.
  return pickProfile({ ...row, kode: row.kode || kode });
}

/**
 * Verify the caller's own signed token and return the reseller code inside it.
 *
 * Shared by every reseller endpoint: nothing in the request decides which code
 * is read. A `?kode=` in the query is deliberately ignored — otherwise these
 * endpoints would be a lookup oracle for other resellers' balances.
 */
async function verifiedCode(
  request: Request,
  url: URL,
  brand: BrandKey,
): Promise<{ ok: true; kode: string } | { ok: false; response: Response }> {
  if (!process.env.RESELLER_API_KEY) {
    return {
      ok: false,
      response: json({ error: "reseller_lookup_not_configured" }, 503),
    };
  }

  const auth =
    request.headers.get("authorization") ||
    url.searchParams.get("authorization") ||
    "";
  if (!auth) {
    return {
      ok: false,
      response: json({ error: "authorization_required" }, 401),
    };
  }

  const { privateKeyBlob } = readBrandConfig(brand);
  if (!privateKeyBlob) {
    return { ok: false, response: json({ error: "private_key_missing" }, 503) };
  }

  let kode = "";
  try {
    const payload = await decryptAuthorization(auth, privateKeyBlob);
    kode = String(payload.idmember || "").trim();
  } catch {
    return { ok: false, response: json({ error: "authorization_invalid" }, 401) };
  }
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(kode)) {
    return { ok: false, response: json({ error: "authorization_invalid" }, 401) };
  }

  return { ok: true, kode };
}

async function resellerResponse(
  request: Request,
  url: URL,
  brand: BrandKey,
): Promise<Response> {
  const check = await verifiedCode(request, url, brand);
  if (!check.ok) return check.response;
  const kode = check.kode;

  const cacheKey = `${brand}:${kode}`;
  const cached = profileCache.get(cacheKey);
  if (cached && Date.now() - cached.storedAt < PROFILE_TTL_MS) {
    return json({ profile: cached.profile, code: kode, cached: true });
  }

  let profile: ResellerProfile | null = null;
  try {
    profile = await fetchReseller(kode);
  } catch {
    return json({ error: "reseller_lookup_failed" }, 502);
  }
  if (!profile) return json({ error: "reseller_not_found", code: kode }, 404);

  profileCache.set(cacheKey, { storedAt: Date.now(), profile });
  return json({ profile, code: kode });
}

/**
 * GET /api/reseller/transactions — the visitor's last few transactions, for
 * the "cek transaksi" quick reply. Same token guard as the profile: the bearer
 * key stays here and the code comes from the token, never from the query.
 */
async function transactionsResponse(
  request: Request,
  url: URL,
  brand: BrandKey,
): Promise<Response> {
  const check = await verifiedCode(request, url, brand);
  if (!check.ok) return check.response;
  const kode = check.kode;

  const asked = Number(url.searchParams.get("limit"));
  const limit = Number.isFinite(asked)
    ? Math.min(Math.max(Math.trunc(asked), 1), TRANSACTION_LIMIT)
    : TRANSACTION_LIMIT;

  const key = (process.env.RESELLER_API_KEY || "").trim();
  const target =
    `${RESELLER_ORIGIN}${RESELLER_PATH}/${encodeURIComponent(kode)}` +
    `/transaksi?limit=${limit}`;

  let payload: { transaksi?: unknown } | null = null;
  try {
    const response = await fetch(target, {
      headers: {
        Accept: "application/json",
        "x-reseller-api-key": asBearer(key),
      },
    });
    if (!response.ok) {
      return json({ error: "transactions_unavailable", code: kode }, 502);
    }
    payload = (await response.json().catch(() => null)) as {
      transaksi?: unknown;
    } | null;
  } catch {
    return json({ error: "transactions_unavailable", code: kode }, 502);
  }

  // Live data, so no cache; only the row shape is whitelisted, never the payload.
  return json({
    code: kode,
    transactions: pickTransactions(payload && payload.transaksi),
  });
}

export default async function middleware(
  request: Request,
): Promise<Response | undefined> {
  const url = new URL(request.url);
  const brand = detectBrand(url);

  // Checked before the internal-bypass header: the bypass only exists so this
  // middleware's own `/index.html` fetch is not rewritten twice, and it must
  // never be a way past the token check on the profile endpoint.
  if (url.pathname === RESELLER_TRANSACTIONS_ENDPOINT) {
    return transactionsResponse(request, url, brand);
  }

  if (url.pathname === RESELLER_ENDPOINT) {
    return resellerResponse(request, url, brand);
  }

  if (request.headers.get("x-mw-internal")) return;

  if (!isDocumentRequest(url)) return;

  const auth = request.headers.get("authorization");
  const config = readBrandConfig(brand);

  const htmlResponse = await fetch(new URL("/index.html", url.origin), {
    headers: { "x-mw-internal": "1" },
  });

  if (!htmlResponse.ok) return;

  const html = await htmlResponse.text();
  const injected = JSON.stringify({
    ...config,
    auth,
  });

  const modified = html.replace(
    "</head>",
    `<script>window.__CRISP_AUTH=${JSON.stringify(auth)};window.__CRISP_CONFIG=${injected}</script></head>`,
  );

  return new Response(modified, {
    headers: {
      "content-type": "text/html; charset=utf-8",
    },
  });
}
