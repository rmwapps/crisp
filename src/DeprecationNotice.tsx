import {
  detectBrand,
  setFavicon,
  BRAND_APK_NAME,
  BRAND_PRIMARY_HEX,
  type BrandKey,
} from "./brand";

const PLAY_STORE_SEARCH = (appName: string) =>
  `https://play.google.com/store/search?q=${encodeURIComponent(appName)}&c=apps`;

/** Brand-specific extra note, shown above the steps. */
const BRAND_NOTE: Record<BrandKey, string> = {
  rmwapps:
    "Paket aplikasi RMW Apps yang lama sudah dihentikan dan digantikan paket baru di Play Store.",
  zonaloket:
    "Paket aplikasi Zona Loket Kuota yang lama sudah dihentikan dan digantikan paket baru di Play Store.",
  loketkuota:
    "Paket aplikasi Loket Kuota yang lama sudah dihentikan dan digantikan paket baru di Play Store.",
  rmwindonesia:
    "Paket aplikasi RMW Indonesia yang lama sudah dihentikan dan digantikan paket baru di Play Store.",
  inframobile:
    "Paket aplikasi Infra Mobile yang lama sudah dihentikan dan digantikan paket baru di Play Store.",
  rumahpulsa:
    "Paket aplikasi Rumah Pulsa yang lama sudah dihentikan dan digantikan paket baru di Play Store.",
  talentamobile:
    "Paket aplikasi Talenta Mobile yang lama sudah dihentikan dan digantikan paket baru di Play Store.",
  affmobile:
    "Paket aplikasi AFF Mobile yang lama sudah dihentikan dan digantikan paket baru di Play Store.",
};

export default function DeprecationNotice() {
  const brand = detectBrand();
  const appName = BRAND_APK_NAME[brand];
  const color = BRAND_PRIMARY_HEX[brand];
  setFavicon(brand);

  const steps = [
    `Hapus (uninstall) aplikasi ${appName} dari perangkat Anda SEKARANG.`,
    `Buka Play Store, cari “${appName}”, lalu pasang paket aplikasi terbaru.`,
    "Buka aplikasi baru dan login kembali seperti biasa.",
  ];

  return (
    <div className="w-screen min-h-dvh bg-white flex justify-center overflow-y-auto">
      <main className="w-full max-w-md px-6 py-10 flex flex-col gap-6">
        {/* Brand header */}
        <header className="flex items-center gap-3">
          <img
            src={`/${brand}.png`}
            alt={appName}
            className="w-12 h-12 rounded-xl object-contain"
          />
          <div className="flex flex-col">
            <span className="text-base font-semibold text-gray-900">
              {appName}
            </span>
            <span className="text-xs text-gray-500">
              Pemberitahuan penting
            </span>
          </div>
        </header>

        {/* Warning card */}
        <section
          className="rounded-2xl p-5 border"
          style={{
            borderColor: `rgba(${hexToRgb(color)}, 0.35)`,
            backgroundColor: `rgba(${hexToRgb(color)}, 0.06)`,
          }}
        >
          <h1 className="text-lg font-bold text-gray-900 leading-snug">
            Aplikasi {appName} Anda sudah kedaluwarsa
          </h1>
          <p className="mt-2 text-sm text-gray-700 leading-relaxed">
            Anda masih menggunakan paket aplikasi{" "}
            <strong>{appName}</strong> versi lama. Build ini{" "}
            <strong>tidak aman</strong> dan{" "}
            <strong>tidak lagi menerima pembaruan perbaikan bug</strong>.
          </p>
          <p className="mt-2 text-sm text-gray-700 leading-relaxed">
            {BRAND_NOTE[brand]}
          </p>
        </section>

        {/* Steps */}
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-gray-900">
            Yang harus Anda lakukan:
          </h2>
          <ol className="flex flex-col gap-3">
            {steps.map((text, i) => (
              <li key={i} className="flex gap-3">
                <span
                  className="mt-0.5 w-6 h-6 shrink-0 rounded-full text-white text-xs font-bold flex items-center justify-center"
                  style={{ backgroundColor: color }}
                >
                  {i + 1}
                </span>
                <span className="text-sm text-gray-700 leading-relaxed">
                  {text}
                </span>
              </li>
            ))}
          </ol>
        </section>

        {/* Play Store button */}
        <a
          href={PLAY_STORE_SEARCH(appName)}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-3 rounded-xl text-white text-sm font-semibold text-center transition-opacity hover:opacity-90"
          style={{ backgroundColor: color }}
        >
          Buka Play Store
        </a>

        {/* Footer note */}
        <footer className="text-xs text-gray-500 leading-relaxed border-t border-gray-100 pt-4">
          Layanan chat di halaman ini sudah tidak aktif dan tidak dapat
          digunakan. Untuk bantuan, gunakan aplikasi terbaru dari Play Store.
        </footer>
      </main>
    </div>
  );
}

function hexToRgb(hex: string): string {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  const n = parseInt(full, 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}
