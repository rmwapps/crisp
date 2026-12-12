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
