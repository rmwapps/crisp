/**
 * FAQ Bot content.
 *
 * Every entry is a question a visitor can tap plus the answer the bot sends
 * back. The panel shows a random handful each time, never all of them, so the
 * list stays readable on a phone.
 *
 * The answers come from the support desk's FAQ. Typos were corrected, wording
 * and the numbered steps were kept — these strings are what the visitor reads.
 */

export interface FaqEntry {
  question: string;
  answer: string;
}

/** How many questions a batch shows at once. */
export const FAQ_BATCH_SIZE = 5;

export const FAQ_COPY = {
  title: "FAQ Bot",
  greeting:
    "Halo kak 👋 Saya FAQ Bot PT Relasi. Silakan pilih pertanyaan di bawah ini, jawabannya langsung saya kirim di sini.",
  menuFirst: "Pilih pertanyaan kakak:",
  menuMore: "Ada pertanyaan lain yang ingin ditanyakan?",
  empty:
    "Semua pertanyaan di sesi ini sudah dijawab. Tekan tombol di bawah untuk melihat pertanyaan lain.",
  refresh: "Tanya pertanyaan lain",
  toggleClosed: "Jawaban cepat untuk kendala umum",
  toggleOpen: "Sembunyikan jawaban cepat",
} as const;

export const FAQ_ENTRIES: readonly FaqEntry[] = [
  {
    question: "Salah nomor tujuan, bisa refund stok?",
    answer:
      "Mohon maaf kak, jika transaksi yang kakak lakukan sudah berhasil, maka stok kakak tidak bisa dikembalikan. Tips: Hindari kesalahan pengetikkan nomor tujuan, PT Relasi tidak bertanggungjawab atas kelalaian membernya.",
  },
  {
    question: "Cara menggagalkan transaksi yang sudah sukses.",
    answer:
      "Mohon maaf kak, jika transaksi yang kakak lakukan sudah berhasil, maka transaksi tidak dapat dibatalkan.",
  },
  {
    question: "Selain aplikasi, apakah saya bisa bertransaksi dengan metode lain?",
    answer:
      "Tentu bisa kk, PT Relasi Multiplatform juga menyediakan metode transaksi via WhatsApp, Telegram, dan WA Center. Kunjungi http://rmwcenter.com/wa-center-2025 untuk nomor WA Center terbaru.",
  },
  {
    question: "Nomor tujuan transaksi sudah benar, tapi transaksi saya gagal terus?",
    answer:
      "Transaksi kakak gagal langsung dari provider bukan dari server kami. Solusi: periksa nomor, aktivasi kartu, dan paket yang sesuai, coba ulangi setelah 15 menit atau hubungi CS Provider nomor tujuan yang kk transaksikan.",
  },
  {
    question:
      "Saya sudah tekan proses, tapi kok tampilan masih dalam proses, padahal sudah lama loh?",
    answer:
      "Transaksi kakak sedang dalam proses kak, namun jika koneksi aplikasi tidak lancar, maka kakak dapat mengecek status transaksi di menu riwayat transaksi.",
  },
  {
    question: "Bagaimana cara mengirim stok ke rekening bank saya?",
    answer: "Kakak bisa menggunakan menu Tarik Stok ke rekening kakak.",
  },
  {
    question: "Apakah saya dapat merubah nama profil saya?",
    answer:
      "Tentu, kakak bisa merubah nama kakak dengan cara ketik di sidemenu messenger. Ketik format: UN.[nama baru].pin",
  },
  {
    question: "ID saya terblokir, apa penyebabnya?",
    answer:
      "Penyebab terjadinya pemblokiran ada beberapa macam. Pertama: pengulangan transaksi denom besar secara berturut-turut. Kedua: transaksi yang gagal diulang secara berdekatan. Ketiga: kesalahan pin lebih dari 10 kali. Keempat: pemblokiran dilakukan oleh Upline kk.",
  },
  {
    question: "Apa blokir tersebut dapat dibuka kembali?",
    answer:
      "Tentu kk, untuk membuka blokir kakak hanya perlu menghubungi Layanan Kustomer di menu bantuan.",
  },
  {
    question: "Bagaimana kalau stok saya tiba-tiba hilang?",
    answer:
      "Kami dapat menjamin kalau stok kakak aman 100% selama kakak tidak memberikan data rahasia seperti PIN, OTP Telegram, OTP WhatsApp kepada oknum-oknum kejahatan siber, atau mengirim validasi ketika kakak tidak sedang melakukan login aplikasi.",
  },
  {
    question: "Apakah saya dapat mengganti PIN saya?",
    answer:
      "Tentu bisa kak, cara mengganti pin: ketik di sidemenu messenger GP.[Pin Lama].[Pin Baru]. Contoh: GP.123456.086753",
  },
  {
    question:
      "HP saya hilang, apakah saya dapat mengamankan data PT Relasi saya?",
    answer:
      "Kami selalu siap membantu mitra dalam kendala tersebut. Kakak hanya perlu validasi data kakak, lalu buka menu Bantuan di aplikasi atau hubungi WhatsApp +62852-7444-4440 / Telepon +62852-7444-4440, maka kami akan membantu untuk instruksi selanjutnya sesuai dengan kelengkapan validasi data kk. Semakin lengkap, semakin mudah pula kakak terbantu.",
  },
  {
    question: "Apa saya dapat mengganti nomor HP saya?",
    answer:
      'Untuk mengganti nomor HP yang terdaftar, ketik permintaan kakak di menu Bantuan: "Ganti nomor utama menjadi [nomor baru]" (contoh: Ganti nomor utama menjadi 085273440022). Atau hubungi WhatsApp +62852-7444-4440 / Telepon +62852-7444-4440.',
  },
  {
    question: "Saya sudah transfer, tapi kenapa stok saya tidak bertambah?",
    answer:
      'Jika kakak sudah transfer sesuai dengan prosedur "Penambahan Stok", maka cukup tunggu 5-15 menit (maksimal), stok kk akan bertambah dengan sendirinya. Namun:\n1. Jika kakak transfer tidak sesuai balasan/menyertakan angka unik di nilai transfer, maka sistem tidak bisa memproses otomatis, silakan konfirmasi manual via menu BANTUAN.\n2. Jika kakak transfer via mesin EDC, prosesnya dimanualkan. Sehubungan ada isu Reversal stok ditarik kembali oleh oknum agen EDC dan jika transfer via mesin EDC proses +24 jam karena ada verifikasi data.\n3. Untuk emergency silakan hubungi kami di menu Bantuan, WhatsApp +62852-7444-4440, atau Telepon +62852-7444-4440.',
  },
  {
    question:
      "Saya deposit di atas jam 21.00 apakah tetap diproses otomatis?",
    answer:
      "Mohon maaf kk, untuk transfer deposit di atas jam 21.00 harap konfirmasi dan akan kami cek jika masuk transfer kakak. Namun jika tidak ada di mutasi, akan kami lanjutkan proses cek esok harinya.",
  },
  {
    question: "Berapa limit top up/deposit stok PT Relasi?",
    answer:
      "Tidak ada limit maksimal untuk deposit stok PT Relasi. Namun limit minimal adalah 50rb.",
  },
  {
    question: "Apakah ada cara menguangkan stok saya?",
    answer:
      "Kakak bisa menggunakan menu tarik stok ke Indomaret & Alfamart atau ke rekening bank jika kakak punya rekening bank.",
  },
  {
    question: "Bagaimana cara mentransfer stok saya?",
    answer:
      "Masuk ke menu transfer stok, pilih transfer bebas untuk transfer ke sesama member PT Relasi atau pilih transfer ke downline jika kakak ingin transfer ke downline. Masukkan ID lengkap (APPSXXXX) dan nominal. Lalu tekan proses.",
  },
  {
    question: "Apa itu markup?",
    answer:
      "Markup adalah selisih harga antara Upline dan Downline, selisih harga tersebut akan diberikan ke upline setiap downline melakukan transaksi.",
  },
  {
    question: "Apa itu Upline?",
    answer:
      "Upline adalah Mitra PT Relasi yang merekrut agen-agen baru dibawah naungan Mitra tersebut. Upline dapat mendaftarkan Agen baru dengan memberikan kode sponsor/referal kepada calon agen atau dengan mendaftarkan secara langsung melalui aplikasi PT Relasi milik upline tersebut.",
  },
  {
    question: "Apa itu Downline?",
    answer:
      "Downline adalah Mitra PT Relasi yang terdaftar dibawah naungan Upline.",
  },
  {
    question: "Apa itu kode sponsor?",
    answer:
      "Kode sponsor adalah kode referal yang dibuat oleh Upline untuk mengundang calon agen mendaftar dengan kode sponsor tersebut. Jika calon agen tadi mendaftar menggunakan kode sponsor, maka otomatis agen tersebut menjadi Downline.",
  },
  {
    question: "Apa saya bisa login di dua HP untuk 2 aplikasi ID yang sama?",
    answer:
      "Mohon maaf kk, untuk alasan keamanan, satu akun PT Relasi hanya dapat login di satu perangkat saja. Solusinya kk bisa menggunakan transaksi via WhatsApp atau Telegram.",
  },
  {
    question:
      "Apakah di PT Relasi menyediakan struk untuk pembayaran PPOB?",
    answer:
      "Tentu kak, kakak dapat mencetak struk di menu 'Cetak Struk' atau di menu 'Riwayat Transaksi'. Tips: Jika belum menghubungkan printer ke perangkat kk, harap sandingkan terlebih dahulu printer ke perangkat kakak.",
  },
  {
    question: "Kuota yang saya dapatkan kenapa tidak sesuai deskripsi?",
    answer:
      "Kuota yang didapatkan sesuai dengan zona ternyaman provider kak, jika kakak berada diluar zona nyaman maka kuota dapat berubah. Contoh: kuota untuk zona Sumatera dan Jawa memiliki lebih banyak kuota dibanding dengan kuota yang kakak dapatkan kalau kakak berada di Sulawesi atau Papua.",
  },
  {
    question:
      "Saya terkendala lupa PIN/PIN salah, bagaimana cara saya mengecek pinnya?",
    answer:
      "Tidak ada cara mengecek pin yang telah terlupakan. Tapi kakak dapat melakukan reset pin dengan mengetik keluhan kakak di sidemenu keluhan, ketik: RESETPIN, tunggu 5-10 menit, pin kakak akan direset menjadi 1234.",
  },
  {
    question: "Saya beli voucher tapi hanya kuota nasional yang dapat digunakan.",
    answer:
      "Kuota lokal dapat digunakan sesuai zonanya. Untuk itu harap cek zonanya terlebih dahulu di deskripsi produk.",
  },
  {
    question:
      "Saya beli voucher untuk zona A, apakah dapat saya tukar untuk zona B?",
    answer:
      "Mohon maaf kk, untuk transaksi voucher yang telah diproses dan muncul serial numbernya, tidak dapat dikembalikan atau ditukar.",
  },
  {
    question: "Kenapa voucher yang saya masukkan tidak valid kk?",
    answer:
      "Pada saat pengisian voucher, pastikan kakak dial nomor yang benar dan masukkan serial number sesuai yang tampil di transaksi sukses. Harap teliti kembali sebelum menekan dial untuk menghindari blokir dari provider jika sering mengisi voucher salah.",
  },
  {
    question: "Kenapa voucher yang saya masukkan expired?",
    answer:
      "Voucher yang kakak gunakan selalu kami pantau masa berlakunya, namun jika kakak memasukkan voucher yang sudah kakak beli dari PT Relasi sudah lama, maka expired bukan menjadi tanggung jawab PT Relasi. Tips: Jika sudah bertransaksi, harap langsung gunakan SN voucher tersebut.",
  },
  {
    question:
      'Nomor token yang saya masukkan "Us4ng" atau "gagal" kak, maksudnya bagaimana ya kk?',
    answer:
      "Stroom token tidak expired dapat digunakan kapan saja dan tidak dapat digunakan selain meteran yang sesuai. Namun jika terjadi kendala saat memasukkan token ke meteran diakibatkan oleh error pada meteran, harap hubungi kantor PLN lokal (KODELOKAL) 123 via telepon untuk info lebih lanjut.",
  },
  {
    question: "Kenapa transaksi token saya gagal-gagal terus?",
    answer:
      "Jika gagal, harap cek ulang nomor meteran yang kakak masukkan. Pastikan tidak ada kesalahan nomor meteran. Kemudian pastikan juga meteran kk tidak dibatasi oleh kuota kWh bulanan.",
  },
  {
    question: "Kenapa saya tidak bisa mengisi token di jam 00.00?",
    answer:
      "Kendala tersebut terkait maintenance sistem atau batasan waktu PLN. Estimasi maintenance sistem PLN yaitu dari jam 23.00 s/d 01.00. Hubungi dukungan pelanggan PLN di 123 untuk informasi lebih lanjut.",
  },
  {
    question: "Kenapa transaksi kode promo lelet ya?",
    answer:
      "Dengan transaksi kode promo, Kakak secara tegas menyetujui untuk bersedia menunggu hingga transaksi berhasil diproses sesuai dengan deskripsi yang telah kami sertakan di menu produk tersebut, serta kakak memahami bahwa ada risiko keterlambatan dalam proses tersebut, dan estimasi keterlambatan tidak ditentukan dari pihak supplier maupun PT Relasi. Kami harap kakak paham dan mau menunggu transaksi ini. Terima kasih.",
  },
];

/** Random integer in `[0, max)`; `crypto` avoids a predictable first batch. */
function randomInt(max: number): number {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return buffer[0]! % max;
  }
  return Math.floor(Math.random() * max);
}

function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = randomInt(index + 1);
    [copy[index], copy[swap]] = [copy[swap]!, copy[index]!];
  }
  return copy;
}

/**
 * A random batch of questions. Passing the questions currently on screen keeps
 * "Tanya pertanyaan lain" from handing back the same list; once the pool is
 * exhausted it starts over.
 */
export function pickFaqQuestions(
  count = FAQ_BATCH_SIZE,
  previous: readonly string[] = [],
): FaqEntry[] {
  const unseen = FAQ_ENTRIES.filter(
    (entry) => !previous.includes(entry.question),
  );
  const pool = unseen.length >= count ? unseen : FAQ_ENTRIES;
  return shuffled(pool).slice(0, count);
}
