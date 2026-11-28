import React from 'react';
import Image from 'next/image';
import Link from 'next/link';

/**
 * Isi dan keterangan tiap kode status HTTP. Dipakai halaman error agar bahasanya seragam dan tidak ada tampilan bawaan browser/Next.js.
 * `hint` = saran singkat untuk pengguna; `caption` = tulisan di bawah foto polaroid.
 */
export const STATUS_COPY = {
  400: { title: 'Permintaan tidak valid', message: 'Ada data yang tidak bisa kami proses. Periksa kembali lalu coba lagi.', caption: 'Kirim ulang' },
  401: { title: 'Sesi berakhir', message: 'Silakan masuk kembali untuk melanjutkan.', caption: 'Masuk lagi' },
  403: { title: 'Akses ditolak', message: 'Kamu tidak punya izin untuk membuka halaman ini.', caption: 'Area terbatas' },
  404: { title: 'Halaman tidak ditemukan', message: 'Alamat yang kamu buka tidak ada atau sudah dipindahkan. Yuk kembali ke beranda.', caption: 'Foto tidak ketemu' },
  408: { title: 'Waktu habis', message: 'Koneksi terlalu lama merespons. Coba muat ulang halaman.', caption: 'Terlalu lama' },
  429: { title: 'Terlalu banyak permintaan', message: 'Tunggu sebentar, lalu coba lagi.', caption: 'Pelan-pelan' },
  500: { title: 'Ada yang tidak beres di sisi kami', message: 'Server sedang bermasalah. Muat ulang halaman, atau coba lagi beberapa saat lagi.', caption: 'Lensa goyang' },
  502: { title: 'Server tidak merespons', message: 'Layanan sedang sulit dihubungi. Coba lagi sebentar lagi.', caption: 'Sinyal putus' },
  503: { title: 'Sedang dalam perawatan', message: 'Kami sedang merapikan sesuatu. Silakan kembali beberapa saat lagi.', caption: 'Sebentar ya' },
};

export const btnPrimary =
  'inline-flex items-center justify-center h-12 px-7 rounded-sm bg-yellow-500 text-ink-900 font-bold text-sm hover:bg-yellow-400 active:bg-yellow-600 btn-fx';
export const btnOutline =
  'inline-flex items-center justify-center h-12 px-7 rounded-sm border border-ink-300 text-ink-900 font-bold text-sm hover:bg-yellow-50 hover:border-ink-900 active:bg-yellow-100 btn-fx';

/** Dua polaroid bertumpuk: kiri berisi kode status besar, kanan berisi maskot. Melayang pelan. */
function Visual({ code, caption }) {
  return (
    <div className="relative mx-auto w-full max-w-sm h-72 sm:h-80" aria-hidden="true">
      <span className="absolute inset-x-6 inset-y-8 rounded-full bg-yellow-100" />
      <figure className="anim-float absolute left-0 top-6 w-[62%] -rotate-6 bg-white p-2.5 pb-9 shadow-float border border-ink-900/10 rounded-xs">
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 h-6 w-16 bg-yellow-300/80 -rotate-3" />
        <div className="aspect-4/3 bg-yellow-500 flex items-center justify-center">
          <span className="font-heading font-extrabold tracking-tighter text-ink-900 text-5xl sm:text-6xl">{code}</span>
        </div>
        <figcaption className="absolute inset-x-3 bottom-2.5 text-center text-xs font-bold uppercase tracking-[0.18em] text-ink-500 truncate">
          {caption}
        </figcaption>
      </figure>
      <figure className="anim-float absolute right-0 bottom-2 w-[48%] rotate-6 bg-white p-2.5 pb-8 shadow-float border border-ink-900/10 rounded-xs [animation-delay:-3s]">
        <div className="relative aspect-square bg-yellow-50">
          <Image src="/icon.png" alt="" fill sizes="160px" className="object-contain p-2" />
        </div>
        <figcaption className="absolute inset-x-3 bottom-2 text-center text-xs font-bold uppercase tracking-[0.18em] text-ink-500">
          Memoribox
        </figcaption>
      </figure>
    </div>
  );
}

/**
 * Halaman status/galat satu layar penuh: logo, kode, judul, penjelasan, dan tombol aksi (children).
 * Server-safe (tanpa hook) sehingga bisa dipakai oleh not-found, error, maupun global-error.
 */
export default function StatusPage({ code = 500, title, message, caption, digest, children }) {
  const copy = STATUS_COPY[code] || STATUS_COPY[500];

  return (
    <main className="relative min-h-screen bg-white text-ink-900 flex items-center overflow-hidden">
      <div className="max-w-5xl w-full mx-auto px-5 sm:px-8 py-12 grid md:grid-cols-2 gap-10 md:gap-6 items-center">
        <div className="order-2 md:order-1 text-center md:text-left">
          <Link href="/" aria-label="Memoribox beranda" className="relative inline-block w-36 h-10 mb-8">
            <Image src="/logo.png" alt="Memoribox" fill sizes="144px" className="object-contain object-left" priority />
          </Link>
          <p className="anim-pop inline-block bg-ink-900 text-yellow-500 text-xs font-bold tracking-wide px-3 py-1.5 rounded-xs rotate-2">
            Error {code}
          </p>
          <h1 style={{ animationDelay: '90ms' }} className="anim-pop mt-5 font-heading font-extrabold tracking-[-0.03em] leading-[1.05] text-4xl sm:text-5xl text-balance">
            {title || copy.title}
          </h1>
          <p style={{ animationDelay: '170ms' }} className="anim-pop mt-4 text-ink-700 leading-relaxed max-w-md mx-auto md:mx-0 text-balance">
            {message || copy.message}
          </p>
          {children && (
            <div style={{ animationDelay: '250ms' }} className="anim-pop mt-8 flex flex-wrap justify-center md:justify-start gap-3">
              {children}
            </div>
          )}
          {digest && <p className="mt-6 text-xs text-ink-500">Kode kesalahan: {digest}</p>}
        </div>

        <div className="order-1 md:order-2">
          <Visual code={code} caption={caption || copy.caption} />
        </div>
      </div>
    </main>
  );
}
