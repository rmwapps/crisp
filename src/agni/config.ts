/**
 * Agni support chat — fixed configuration.
 *
 * One website id serves every brand; the brand travels with the visitor in
 * `custom_data` so the desk can tell where a conversation came from.
 */

export const AGNI_API =
  (import.meta.env.VITE_AGNI_API as string | undefined) ??
  "https://help.relasimitra.com/api/v1";

export const AGNI_WEBSITE_ID =
  (import.meta.env.VITE_AGNI_WEBSITE_ID as string | undefined) ??
  "66cd1320-866c-4f75-8ecf-e01fa7f4cfcc";

/** Indonesian copy, shared by every brand. */
export const CHAT_COPY = {
  subtitle: "Kami biasanya membalas dalam beberapa menit",
  placeholder: "Tulis pertanyaan kakak di sini…",
  greeting: "Halo 👋",
  intro: "Ada yang bisa kami bantu?",
  connect: "Menghubungkan…",
  retry: "Coba lagi",
  failed: "Percakapan gagal dimuat.",
} as const;
