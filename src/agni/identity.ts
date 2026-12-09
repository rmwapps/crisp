import { decryptAuthorization, type DecryptedPayload } from "../decrypt";
import { debug } from "../DebugPanel";
import { RESELLER_ENDPOINT, type ResellerProfile } from "../reseller";

export interface Identity {
  /**
   * Decrypted member id, used as the visitor name.
   *
   * `null` when the Authorization header is missing or fails to decrypt: no
   * identity is invented. The session then opens under an anonymous
   * `Visitor 1234` tag (Agni's own widget convention) instead.
   */
  name: string | null;
  source: "decrypt" | "none";
  /**
   * Reseller row behind `name`, resolved server-side by `/api/reseller`.
   *
   * `null` whenever the token, the lookup key or the row is missing — the chat
   * must still open, so every failure here is soft.
   */
  profile: ResellerProfile | null;
}

function runtimeConfig() {
  const injected = window.__CRISP_CONFIG;
  return {
    auth: injected?.auth ?? null,
    privateKeyBlob: injected?.privateKeyBlob ?? "",
  };
}

/**
 * Ask the middleware for the reseller row behind the token.
 *
 * The request carries the same signed token the APK sent: the endpoint uses it
 * as the authorisation proof and reads the code out of it, so this cannot be
 * turned into a lookup for someone else's reseller code.
 */
async function lookupProfile(
  auth: string,
  brand: string,
): Promise<ResellerProfile | null> {
  try {
    const response = await fetch(`${RESELLER_ENDPOINT}?brand=${encodeURIComponent(brand)}`, {
      headers: { Accept: "application/json", Authorization: auth },
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      debug(
        "[reseller] lookup unavailable:",
        response.status,
        (payload && payload.error) || "",
      );
      return null;
    }
    const profile = (payload && payload.profile) || null;
    if (!profile) {
      // Not an error: no key configured yet, or `vite dev` with no middleware.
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
 * Resolve the visitor identity from the APK's signed Authorization header.
 *
 * Unchanged from the Crisp build: the Vercel middleware injects the header and
 * the encrypted key blob, `decrypt.ts` verifies + unwraps it, and the member id
 * becomes the visitor's name on the Agni session. The member id is a reseller
 * code, so it doubles as the key for the profile lookup.
 */
export async function resolveIdentity(brand: string): Promise<Identity> {
  const config = runtimeConfig();
  const authFromHeader =
    typeof config.auth === "string" && config.auth.length > 0
      ? config.auth
      : typeof window.__CRISP_AUTH === "string"
        ? window.__CRISP_AUTH
        : null;
  const authFromParam = new URLSearchParams(window.location.search).get(
    "authorization",
  );
  const authValue = authFromHeader || authFromParam;
  const privateKeyBlob = config.privateKeyBlob;

  debug("URL:", window.location.href);
  debug("window.__CRISP_CONFIG:", !!window.__CRISP_CONFIG);
  debug(
    "middleware injected:",
    window.__CRISP_CONFIG?.injectedByMiddleware === true,
  );
  debug("private key env:", window.__CRISP_CONFIG?.privateKeyEnvName || "none");
  debug(
    "middleware has private key:",
    window.__CRISP_CONFIG?.hasPrivateKeyBlob === true,
  );
  debug("window.__CRISP_AUTH:", !!authFromHeader);
  debug("?authorization= param:", !!authFromParam);
  debug("privateKeyBlob length:", privateKeyBlob.length);

  if (authValue && privateKeyBlob) {
    debug("authValue (first 80 chars):", authValue.substring(0, 80) + "...");
    try {
      debug("Decrypting...");
      const payload: DecryptedPayload = await decryptAuthorization(
        authValue,
        privateKeyBlob,
      );
      debug("✓ Decrypt success! idmember:", payload.idmember);
      const profile = await lookupProfile(authValue, brand);
      return { name: payload.idmember, source: "decrypt", profile };
    } catch (err) {
      debug("✗ Decrypt failed — no name will be sent:", err);
    }
  } else if (authValue && !privateKeyBlob) {
    debug("⚠ Auth found but privateKeyBlob is empty");
  } else if (!authValue && privateKeyBlob) {
    debug("No auth from header or URL");
  } else {
    debug("⚠ Both auth and PRIVATE_KEY_BLOB are missing");
  }

  return { name: null, source: "none", profile: null };
}
