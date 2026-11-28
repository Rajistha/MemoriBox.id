import React from 'react';

/**
 * Kerangka memuat untuk halaman publik (paket, lokasi, jadwal, galeri): bilah atas, judul, dan deretan kartu berbentuk
 * sama dengan halaman asli supaya tidak ada lompatan tata letak saat isi tiba.
 */
export default function Loading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="min-h-screen bg-white">
      <span className="sr-only">Memuat halaman</span>
      <div className="h-24 border-b border-line">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between">
          <div className="skeleton rounded-sm w-40 h-11" />
          <div className="hidden lg:flex gap-8">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton rounded-sm w-16 h-4" />
            ))}
          </div>
          <div className="skeleton rounded-sm w-32 h-10" />
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-20">
        <div className="skeleton rounded-sm w-28 h-6" />
        <div className="skeleton rounded-sm w-full max-w-xl h-12 mt-5" />
        <div className="skeleton rounded-sm w-full max-w-md h-5 mt-4" />

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="border border-line rounded-sm overflow-hidden">
              <div className="skeleton rounded-none aspect-4/3" />
              <div className="p-5 space-y-3">
                <div className="skeleton rounded-sm w-1/3 h-4" />
                <div className="skeleton rounded-sm w-3/4 h-7" />
                <div className="skeleton rounded-sm w-full h-11 mt-4" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
