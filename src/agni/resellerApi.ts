import {
  RESELLER_DEPOSITS_ENDPOINT,
  RESELLER_ENDPOINT,
  RESELLER_TRANSACTIONS_ENDPOINT,
  type Deposit,
  type ResellerProfile,
  type Transaction,
} from "../reseller";
import { debug } from "../DebugPanel";

/**
 * Calls into the two server-side reseller endpoints.
 *
 * The bearer key never comes near this file — `middleware.ts` holds it and uses
 * the signed token below as the authorisation proof. The token is the same one
 * the APK already handed the page, so it is kept in a module variable instead
 * of being threaded through every component.
 */

let authToken = "";

export function rememberAuth(value: string | null): void {
  authToken = value ?? "";
}

function request(path: string, brand: string): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (authToken) headers.Authorization = authToken;
  return fetch(`${path}?brand=${encodeURIComponent(brand)}`, { headers });
}

function errorCode(payload: unknown): string {
  const code =
    payload && typeof payload === "object"
      ? (payload as { error?: unknown }).error
      : null;
  return typeof code === "string" ? code : "";
}

/**
 * The reseller row behind the token, or `null` when anything is missing.
 * Never throws: the chat must open whether or not the lookup works.
 */
export async function fetchProfile(
  brand: string,
): Promise<ResellerProfile | null> {
  try {
    const response = await request(RESELLER_ENDPOINT, brand);
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      debug("[reseller] lookup unavailable:", response.status, errorCode(payload));
      return null;
    }
    const profile = (payload && payload.profile) || null;
    if (!profile) {
      // Not an error as such: no key configured, or `vite dev` without middleware.
      debug("[reseller] lookup returned no profile", response.status);
      return null;
    }
    debug("[reseller] profile:", profile.kode, profile.nama || "");
    return profile;
  } catch (cause) {
    debug("[reseller] lookup failed:", cause);
    return null;
  }
}

/**
 * The visitor's last few transactions. Unlike the profile this one *does*
 * throw, because the quick reply has to tell the visitor it could not load.
 */
export async function fetchTransactions(brand: string): Promise<Transaction[]> {
  const response = await request(RESELLER_TRANSACTIONS_ENDPOINT, brand);
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    debug("[reseller] transactions unavailable:", response.status, errorCode(payload));
    throw new Error(errorCode(payload) || "transactions_unavailable");
  }
  const rows = (payload && payload.transactions) || [];
  debug("[reseller] transactions:", rows.length);
  return rows as Transaction[];
}

/**
 * The visitor's last few deposits, for the "stok belum masuk" chip. Throws for
 * the same reason as `fetchTransactions`: the chip shows a retry instead of
 * pretending there is nothing to pick.
 */
export async function fetchDeposits(brand: string): Promise<Deposit[]> {
  const response = await request(RESELLER_DEPOSITS_ENDPOINT, brand);
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    debug("[reseller] deposits unavailable:", response.status, errorCode(payload));
    throw new Error(errorCode(payload) || "deposits_unavailable");
  }
  const rows = (payload && payload.deposits) || [];
  debug("[reseller] deposits:", rows.length);
  return rows as Deposit[];
}
