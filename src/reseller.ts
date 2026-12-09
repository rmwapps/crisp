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
