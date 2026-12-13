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
  subtitle: "Kami akan segera membantu...",
  placeholder: "Tulis pertanyaan kakak di sini…",
  greeting: "Halo 👋",
  intro: "Ada yang bisa kami bantu?",
  connect: "Menghubungkan…",
  retry: "Coba lagi",
  failed: "Percakapan gagal dimuat.",

  /** The desk closes a chat, then asks for a score — never before. */
  ratingQuestion: "Bagaimana percakapan ini?",
  ratingThanks: "Terima kasih atas penilaiannya!",
  ratingLabel: "Nilai percakapan ini",
} as const;

/**
 * Canned replies above the composer.
 *
 * None of them send on their own: a tap fills the draft and the visitor presses
 * send, same contract as `?message=` in prefill.ts. That is what gives the
 * stock notice room to be read instead of landing in the desk as a ticket.
 */
export const QUICK_REPLIES = {
  heading: "Balasan cepat",

  stockLabel: "Stok belum masuk",
  stockText: "Mohon bantu isi, stok saya belum masuk.",
  stockNotice:
    "Isi stok biasanya masuk dalam 5–10 menit. Cek dulu sebentar, pesannya sudah disiapkan di kolom bawah — atau pilih deposit yang belum masuk dari daftar di bawah.",

  /**
   * The stock chip's pick list: the visitor's last few deposits, so the desk
   * gets the amount and date instead of only "stok saya belum masuk".
   */
  depositHeading: "Mohon bantu isi stok saya yang belum masuk",
  depositEmpty: "Belum ada deposit yang bisa dipilih.",
  depositFailed: "Deposit tidak bisa dimuat.",
  depositLoading: "Memuat deposit…",

  nominalLabel: "Salah nominal isi stok.",
  nominalText:
    "Mohon bantu proses isi stok via bank tidak sesuai nominal tiket",
  nominalNotice:
    "Tidak perlu transfer ulang — isi stok dengan nominal yang salah tetap kami proses sesuai prosedur. Cukup lampirkan bukti transfernya di chat ini.",

  followUpLabel: "Follow up",
  followUpText: "Bagaimana kelanjutan komplain saya kak?",

  transactionLabel: "Cek transaksi",
  transactionHeading: "Mohon bantu cek transaksi saya",
  transactionEmpty: "Belum ada transaksi yang bisa dipilih.",
  transactionFailed: "Transaksi tidak bisa dimuat.",
  loading: "Memuat transaksi…",
  retry: "Coba lagi",
  close: "Tutup",

  /**
   * Used instead of the picker when decryption failed: with no reseller code
   * the lookup cannot resolve anything, so the chip just asks for help.
   */
  transactionFallbackLabel: "Bantu cek transaksi",
  transactionFallbackText: "Mohon bantu cek transaksi saya",

  limitedLabel: "Transaksi dibatasi",
  limitedText: (code: string | null) =>
    `Mohon bantu kendala transaksi dibatasi, ID saya adalah: ${code ?? ""}`.trim(),
} as const;
