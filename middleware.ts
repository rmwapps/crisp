/**
 * Vercel routing middleware — deliberately ONE self-contained file.
 *
 * Do not add relative imports here. The Vercel nodejs runtime compiles this
 * file to /var/task/middleware.js without emitting its local dependencies, so
 * any `import … from "./src/x"` fails at module load with
 * ERR_MODULE_NOT_FOUND and every request on the site becomes
 * 500 MIDDLEWARE_INVOCATION_FAILED — which is what production did from fcbac21
 * until this rewrite.
 *
 * Between the generated:start and generated:end markers this file carries a
 * copy of:
 *   - src/sha3-hmac.ts   (hmacSha3_512)
 *   - src/decrypt.ts     (decryptAuthorization, PKCS#1 → PKCS#8, byte helpers)
 *   - src/reseller.ts    (endpoints, row whitelists, limit clamp)
 *
 * Those three stay the source of truth for the browser bundle, and that block
 * is rewritten from them by `bun run build:middleware` — which `bun run build`
 * runs — so it cannot go stale. Edit the src files, never the copy.
 *
 * `js-sha3` is the only import allowed: it comes from node_modules and is
 * traced normally.
 */

// js-sha3 is CommonJS (`module.exports = methods`), so Node's ESM loader sees
// no named exports — the default import is the module object itself.
import jsSha3 from "js-sha3";

const sha3_512 = (jsSha3 as unknown as typeof import("js-sha3")).sha3_512;

// >>> generated:start — rewritten from src/sha3-hmac.ts, src/decrypt.ts and
// src/reseller.ts by `bun run build:middleware`. Do not edit this block.
// ═══════════════════════════════════════════════════════════
//  Copied from src/sha3-hmac.ts
// ═══════════════════════════════════════════════════════════

/**
 * HMAC-SHA3-512 implementation using the `js-sha3` library.
 *
 * The Web Crypto API does not support SHA3-512 for HMAC in all browsers,
 * so we implement it manually here.
 *
 * HMAC construction (RFC 2104):
 *   HMAC(K, m) = H((K' ⊕ opad) || H((K' ⊕ ipad) || m))
 *
 * For SHA3-512:
 *   B (block size) = 72 bytes (the rate r of SHA3-512)
 *   L (output size) = 64 bytes
 */



/** Block size for SHA3-512 (rate r = 576 bits = 72 bytes) */
const B = 72;

/**
 * Compute HMAC-SHA3-512.
 *
 * @param key   HMAC key (raw bytes)
 * @param data  Message to authenticate (raw bytes)
 * @returns     64-byte HMAC digest
 */
export function hmacSha3_512(key: Uint8Array, data: Uint8Array): Uint8Array {
  // 1. If key is longer than B, hash it
  let k: Uint8Array;
  if (key.length > B) {
    const hashBuf = sha3_512.create().update(key).arrayBuffer();
    k = new Uint8Array(hashBuf);
  } else {
    k = new Uint8Array(key);
  }

  // 2. Pad key to B bytes
  const paddedKey = new Uint8Array(B);
  paddedKey.set(k);

  // 3. Compute inner hash: H((K ⊕ ipad) || message)
  const ipad = new Uint8Array(B);
  const opad = new Uint8Array(B);
  for (let i = 0; i < B; i++) {
    ipad[i] = paddedKey[i]! ^ 0x36;
    opad[i] = paddedKey[i]! ^ 0x5c;
  }

  const innerHash = sha3_512.create().update(ipad).update(data).arrayBuffer();

  // 4. Compute outer hash: H((K ⊕ opad) || inner_hash)
  const result = sha3_512
    .create()
    .update(opad)
    .update(new Uint8Array(innerHash))
    .arrayBuffer();

  return new Uint8Array(result);
}

// ═══════════════════════════════════════════════════════════
//  Copied from src/decrypt.ts
// ═══════════════════════════════════════════════════════════

/**
 *
 * Implements the EXACT algorithm from the original PHP source:
 *   - SHA-512(authKey) → hex string → base64_decode → HMAC key
 *   - HMAC-SHA3-512 for verification
 *   - AES-256-CBC decrypt → RSA-OAEP decrypt
 *
 * NOTE: SHA3-512 HMAC requires a browser that supports Web Crypto
 *       `hash: "SHA3-512"`. If unavailable, falls back to a pure-JS
 *       implementation loaded on demand.
 */

export interface DecryptedPayload {
  idmember: string;
  token: string;
  date: string;
}

// ═══════════════════════════════════════════════════════════
//  Byte helpers
// ═══════════════════════════════════════════════════════════

/** @internal */
export function newU8(n: number): Uint8Array<ArrayBuffer> {
  return new Uint8Array(new ArrayBuffer(n)) as Uint8Array<ArrayBuffer>;
}

/** @internal */
export function fromBase64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const out = newU8(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** @internal */
export function hexEncode(buf: ArrayBuffer): string {
  const v = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < v.length; i++) s += v[i]!.toString(16).padStart(2, "0");
  return s;
}

/** @internal */
export function hexDecode(hex: string): Uint8Array<ArrayBuffer> {
  const out = newU8(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2)
    out[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  return out;
}

/** @internal */
export function copyRange(
  src: Uint8Array,
  start: number,
  end?: number,
): Uint8Array<ArrayBuffer> {
  const e = end ?? src.length;
  const out = newU8(e - start);
  for (let i = start; i < e; i++) out[i - start] = src[i]!;
  return out;
}

// ── PEM → DER ──

/** @internal */
export function pemToDer(pem: string): Uint8Array<ArrayBuffer> {
  return fromBase64(
    pem
      .replace(/-----BEGIN [\w\s]+ KEY-----/g, "")
      .replace(/-----END [\w\s]+ KEY-----/g, "")
      .replace(/\s/g, ""),
  );
}

// ── DER building (PKCS#1 → PKCS#8) ──

function derTag(tag: number, content: Uint8Array): Uint8Array<ArrayBuffer> {
  const len = content.length;
  const hdr: number[] =
    len < 0x80
      ? [tag, len]
      : (() => {
          const b: number[] = [];
          let n = len;
          while (n > 0) {
            b.unshift(n & 0xff);
            n >>>= 8;
          }
          return [tag, 0x80 | b.length, ...b];
        })();
  const out = newU8(hdr.length + len);
  for (let i = 0; i < hdr.length; i++) out[i] = hdr[i]!;
  out.set(content, hdr.length);
  return out;
}

function derSeq(c: Uint8Array) {
  return derTag(0x30, c);
}
function derOct(c: Uint8Array) {
  return derTag(0x04, c);
}

function derInt(v: number): Uint8Array<ArrayBuffer> {
  const b: number[] = [];
  let n = Math.abs(v);
  while (n > 0) {
    b.unshift(n & 0xff);
    n >>>= 8;
  }
  if (b.length === 0) b.push(0);
  if (b[0]! & 0x80) b.unshift(0);
  const d = newU8(b.length);
  for (let i = 0; i < b.length; i++) d[i] = b[i]!;
  return derTag(0x02, d);
}

function cat(...as: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = newU8(as.reduce((s, a) => s + a.length, 0));
  let off = 0;
  for (const a of as) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}

/** @internal */
export function pkcs1ToPkcs8(k: Uint8Array): Uint8Array<ArrayBuffer> {
  const oid = new Uint8Array([
    0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01,
    0x01, 0x05, 0x00,
  ]);
  return derSeq(
    cat(derInt(0), derSeq(oid as Uint8Array<ArrayBuffer>), derOct(k)),
  );
}

// ── Constant-time compare ──

function timingSafe(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i]! ^ b[i]!;
  return d === 0;
}

// ═══════════════════════════════════════════════════════════
//  SHA3-512 HMAC — pure JS fallback using js-sha3
// ═══════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════
//  Main decrypt (PHP-compatible algorithm)
// ═══════════════════════════════════════════════════════════

/**
 * Uses the ORIGINAL PHP algorithm:
 *   - HMAC key = base64_decode(hex(SHA-512(base64_decode(authKey))))
 *   - HMAC algorithm: SHA3-512
 *   - AES-256-CBC decrypt → RSA-OAEP decrypt
 *
 * @param authHeader       `ENC Key="<base64>", Signature="<base64>"`
 * @param privateKeyBlob   Base64 blob from the admin panel
 */
export async function decryptAuthorization(
  authHeader: string,
  privateKeyBlob: string,
): Promise<DecryptedPayload> {
  const subtle = crypto.subtle as any;

  // ── 1. Parse header ──
  const m = authHeader.match(/ENC Key="([^"]+)", Signature="([^"]+)"/);
  if (!m) throw new Error("Invalid auth header");

  const authKey = fromBase64(m[1]!); // 32 bytes
  const signature = fromBase64(m[2]!);
  const mix = fromBase64(privateKeyBlob); // private key blob
  if (mix.length < 80) throw new Error("Blob too short");

  const iv = copyRange(mix, 0, 16);
  const storedHmac = copyRange(mix, 16, 80);
  const encPem = copyRange(mix, 80);

  // ── 2. HMAC key derivation (PHP-compatible) ──
  //   SHA-512(authKey) → hex string → base64_decode → HMAC key
  const sha512Buf = await subtle.digest("SHA-512", authKey);
  const sha512Hex = hexEncode(sha512Buf); // 128 hex chars
  const hmacKey = fromBase64(sha512Hex); // base64_decode the hex! (≈96 bytes)

  // ── 3. Verify HMAC-SHA3-512 (pure JS) ──
  const computedHmac = hmacSha3_512(hmacKey, encPem);
  if (!timingSafe(storedHmac, computedHmac)) {
    throw new Error("HMAC mismatch");
  }

  // ── 4. AES-256-CBC → PEM private key ──
  const ak = await subtle.importKey("raw", authKey, "AES-CBC", false, [
    "decrypt",
  ]);
  const pemBuf = await subtle.decrypt({ name: "AES-CBC", iv }, ak, encPem);
  const pemString = new TextDecoder().decode(pemBuf);

  // ── 5. Import RSA key (PKCS#8 first, fallback PKCS#1) ──
  const rsaParams = { name: "RSA-OAEP", hash: "SHA-1" };
  let rk: any;
  try {
    rk = await subtle.importKey(
      "pkcs8",
      pemToDer(pemString),
      rsaParams,
      false,
      ["decrypt"],
    );
  } catch {
    rk = await subtle.importKey(
      "pkcs8",
      pkcs1ToPkcs8(pemToDer(pemString)),
      rsaParams,
      false,
      ["decrypt"],
    );
  }

  // ── 6. RSA-OAEP → JSON ──
  const raw = await subtle.decrypt({ name: "RSA-OAEP" }, rk, signature);
  return JSON.parse(new TextDecoder().decode(raw)) as DecryptedPayload;
}

// ═══════════════════════════════════════════════════════════
//  Copied from src/reseller.ts
// ═══════════════════════════════════════════════════════════

/**
 * Reseller lookup — shared shape.
 *
 * The APK's signed Authorization token unwraps to a reseller code (`APPS0119`),
 * which is all the desk currently knows about the visitor. The reseller API
 * behind that code needs a bearer key, so the lookup cannot happen in the
 * browser: `middleware.ts` serves `GET /api/reseller`, verifies the token,
 * fetches the row and returns only this whitelisted half.
 *
 * Whitelist, not blacklist. Left out on purpose:
 *   - `pin`             transaction PIN, nobody at the desk may see it
 *   - `nomor_ktp`, `npwp`   identity documents
 *   - `email`, `nomor_hp`, `alamat`   personal contact data, not support context
 *   - `keterangan`, `kode_referral`   empty/noise in practice
 * Add a field here if the desk actually needs it — never forward the raw row.
 */

/** Raw row as the reseller API returns it (only the fields we read). */
export interface ResellerRow {
  aktif?: number | boolean | null;
  kode?: string | null;
  nama?: string | null;
  nama_pemilik?: string | null;
  kode_upline?: string | null;
  kode_level?: string | null;
  kode_area?: string | null;
  poin?: number | null;
  saldo?: number | null;
  komisi?: number | null;
  tgl_daftar?: string | null;
  tgl_aktivitas?: string | null;
}

export interface ResellerProfile {
  kode: string;
  nama: string | null;
  pemilik: string | null;
  upline: string | null;
  level: string | null;
  area: string | null;
  aktif: boolean;
  daftar: string | null;
  aktivitas: string | null;
  poin: number | null;
  saldo: number | null;
  komisi: number | null;
}

export const RESELLER_ENDPOINT = "/api/reseller";
export const RESELLER_TRANSACTIONS_ENDPOINT = "/api/reseller/transactions";
export const RESELLER_DEPOSITS_ENDPOINT = "/api/reseller/deposits";

/** Upstream sends `transaksi: [...]` with these four fields. */
export interface TransactionRow {
  kode?: number | string | null;
  kode_produk?: string | null;
  tgl_entri?: string | null;
  tujuan?: string | null;
}

export interface Transaction {
  kode: string;
  produk: string;
  waktu: string;
  tujuan: string;
}

/** Never ask for more than a handful: the reply shows a short pick list. */
export const TRANSACTION_LIMIT = 5;
export const DEPOSIT_LIMIT = 5;

/**
 * Read a `?limit=` the caller may or may not have sent.
 *
 * `Number(null)` is `0`, not `NaN`, which is how an absent parameter once
 * clamped to 1 and the pick list showed a single row. Missing or unparseable
 * means the default, not the minimum.
 */
export function parseLimit(
  raw: string | null,
  max: number = TRANSACTION_LIMIT,
): number {
  if (raw === null || raw.trim() === "") return max;
  const asked = Number(raw);
  if (!Number.isFinite(asked)) return max;
  return Math.min(Math.max(Math.trunc(asked), 1), max);
}

function scalar(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

export function pickTransaction(row: TransactionRow): Transaction | null {
  const kode = scalar(row.kode);
  if (!kode) return null;
  return {
    kode,
    produk: scalar(row.kode_produk),
    waktu: scalar(row.tgl_entri),
    tujuan: scalar(row.tujuan),
  };
}

export function pickTransactions(rows: unknown): Transaction[] {
  if (!Array.isArray(rows)) return [];
  const out: Transaction[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const picked = pickTransaction(row as TransactionRow);
    if (picked) out.push(picked);
    if (out.length >= TRANSACTION_LIMIT) break;
  }
  return out;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

/**
 * `2026-12-08 14:42:33` → `08 Des 2026, 14.42`.
 *
 * Parsed by hand rather than through `Date`: the upstream stamps are local
 * wall-clock time with no zone, and `new Date()` would shift them.
 */
export function formatTransactionTime(raw: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(raw);
  if (!match) return raw;
  const [, year, month, day, hour, minute] = match;
  const label = MONTHS[Number(month) - 1] ?? month;
  return `${day} ${label} ${year}, ${hour}.${minute}`;
}

/** The message a visitor sends after picking a transaction. */
export function transactionMessage(
  transaction: Transaction,
  heading: string,
): string {
  const lines = [heading, `Kode: ${transaction.kode}`];
  if (transaction.produk) lines.push(`Produk: ${transaction.produk}`);
  if (transaction.tujuan) lines.push(`Nomor: ${transaction.tujuan}`);
  if (transaction.waktu) {
    lines.push(`Tanggal: ${formatTransactionTime(transaction.waktu)}`);
  }
  return lines.join("\n");
}

/**
 * Upstream sends `deposit: [...]`. Only these five fields are read; the raw row
 * (which also carries `kode_reseller`) never leaves the server.
 */
export interface DepositRow {
  jumlah?: number | string | null;
  status?: string | null;
  status_label?: string | null;
  waktu?: string | null;
  tgl_status?: string | null;
}

export interface Deposit {
  jumlah: number | null;
  status: string;
  statusLabel: string;
  waktu: string;
  tglStatus: string;
}

function amount(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function pickDeposit(row: DepositRow): Deposit | null {
  const waktu = scalar(row.waktu);
  const jumlah = amount(row.jumlah);
  // A row without a date or an amount cannot be told apart from any other.
  if (!waktu && jumlah === null) return null;
  return {
    jumlah,
    status: scalar(row.status),
    statusLabel: scalar(row.status_label),
    waktu,
    tglStatus: scalar(row.tgl_status),
  };
}

export function pickDeposits(rows: unknown): Deposit[] {
  if (!Array.isArray(rows)) return [];
  const out: Deposit[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const picked = pickDeposit(row as DepositRow);
    if (picked) out.push(picked);
    if (out.length >= DEPOSIT_LIMIT) break;
  }
  return out;
}

/** `503359` → `Rp503.359`; `null` → empty, so the message skips the line. */
export function formatRupiah(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "";
  const rounded = Math.trunc(value);
  const sign = rounded < 0 ? "-" : "";
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `Rp${sign}${digits}`;
}

/** Stable key for a deposit row: upstream sends no id. */
export function depositKey(deposit: Deposit): string {
  return `${deposit.waktu}|${deposit.jumlah}|${deposit.status}`;
}

/** The message a visitor sends after picking a deposit. */
export function depositMessage(deposit: Deposit, heading: string): string {
  const lines = [heading];
  const rupiah = formatRupiah(deposit.jumlah);
  if (rupiah) lines.push(`Jumlah: ${rupiah}`);
  if (deposit.waktu) {
    lines.push(`Tanggal: ${formatTransactionTime(deposit.waktu)}`);
  }
  if (deposit.statusLabel) lines.push(`Status: ${deposit.statusLabel}`);
  return lines.join("\n");
}

/** Trim, drop empties, so the desk never shows blank custom-data rows. */
function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function money(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function pickProfile(row: ResellerRow): ResellerProfile {
  return {
    kode: text(row.kode) ?? "",
    nama: text(row.nama),
    pemilik: text(row.nama_pemilik),
    upline: text(row.kode_upline),
    level: text(row.kode_level),
    area: text(row.kode_area),
    aktif: row.aktif === 1 || row.aktif === true,
    daftar: text(row.tgl_daftar),
    aktivitas: text(row.tgl_aktivitas),
    poin: money(row.poin),
    saldo: money(row.saldo),
    komisi: money(row.komisi),
  };
}

/**
 * Agni's `custom_data` is a flat map shown row by row in the desk, so the
 * profile is flattened with a `reseller_` prefix rather than nested.
 */
export function profileForDesk(
  profile: ResellerProfile | null,
): Record<string, string | number> {
  if (!profile) return {};
  const out: Record<string, string | number> = {};
  const put = (key: string, value: string | number | null) => {
    if (value !== null && value !== "") out[key] = value;
  };

  put("reseller_kode", profile.kode || null);
  put("reseller_nama", profile.nama);
  put("reseller_pemilik", profile.pemilik);
  put("reseller_upline", profile.upline);
  put("reseller_level", profile.level);
  put("reseller_area", profile.area);
  out.reseller_status = profile.aktif ? "aktif" : "nonaktif";
  put("reseller_daftar", profile.daftar);
  put("reseller_aktivitas", profile.aktivitas);
  put("reseller_poin", profile.poin);
  put("reseller_saldo", profile.saldo);
  put("reseller_komisi", profile.komisi);

  return out;
}
// <<< generated:end

// ═══════════════════════════════════════════════════════════
//  Middleware
// ═══════════════════════════════════════════════════════════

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
 * One upstream GET against a reseller sub-resource. `null` covers both a
 * rejected upstream and a network failure: every caller answers 502 either way.
 */
async function fetchResellerList(
  kode: string,
  suffix: string,
): Promise<{ payload: Record<string, unknown> | null } | null> {
  const key = (process.env.RESELLER_API_KEY || "").trim();
  const target =
    `${RESELLER_ORIGIN}${RESELLER_PATH}/${encodeURIComponent(kode)}${suffix}`;

  try {
    const response = await fetch(target, {
      headers: {
        Accept: "application/json",
        "x-reseller-api-key": asBearer(key),
      },
    });
    if (!response.ok) return null;
    const payload = (await response.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    return { payload };
  } catch {
    return null;
  }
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

  const limit = parseLimit(url.searchParams.get("limit"), TRANSACTION_LIMIT);
  const result = await fetchResellerList(kode, `/transaksi?limit=${limit}`);
  if (!result) {
    return json({ error: "transactions_unavailable", code: kode }, 502);
  }

  // Live data, so no cache; only the row shape is whitelisted, never the payload.
  return json({
    code: kode,
    transactions: pickTransactions(result.payload && result.payload.transaksi),
  });
}

/**
 * GET /api/reseller/deposits — the visitor's last few deposits, for the "stok
 * belum masuk" chip. Same guard and whitelist rule as transactions; upstream
 * exposes them under `/deposit`, not `/deposits`.
 */
async function depositsResponse(
  request: Request,
  url: URL,
  brand: BrandKey,
): Promise<Response> {
  const check = await verifiedCode(request, url, brand);
  if (!check.ok) return check.response;
  const kode = check.kode;

  const limit = parseLimit(url.searchParams.get("limit"), DEPOSIT_LIMIT);
  const result = await fetchResellerList(kode, `/deposit?limit=${limit}`);
  if (!result) {
    return json({ error: "deposits_unavailable", code: kode }, 502);
  }

  return json({
    code: kode,
    deposits: pickDeposits(result.payload && result.payload.deposit),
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

  if (url.pathname === RESELLER_DEPOSITS_ENDPOINT) {
    return depositsResponse(request, url, brand);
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
