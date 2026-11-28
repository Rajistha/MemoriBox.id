import React from 'react';
import Link from 'next/link';
import { FiArrowRight } from 'react-icons/fi';

/** Ajakan cek jadwal di beranda berupa pita kuning; kalender lengkap ada di halaman /jadwal. */
export function BookingCalendarSection() {
  return (
    <section id="jadwal" className="bg-yellow-500 text-ink-900">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 md:py-16 text-center">
        <span className="inline-block rotate-2 bg-ink-900 text-yellow-500 text-xs font-bold uppercase tracking-[0.14em] px-3 py-1.5 rounded-xs">
          Ketersediaan
        </span>
        <h2 className="mt-5 font-heading font-bold text-3xl sm:text-5xl tracking-tight leading-[1.05] text-balance">Cek tanggal acara Anda.</h2>
        <p className="mt-4 text-ink-900/80 leading-relaxed">Lihat tanggal yang masih tersedia sebelum memesan.</p>
        <Link
          href="/jadwal"
          className="mt-8 inline-flex items-center justify-center gap-2 h-12 px-7 rounded-sm bg-ink-900 text-white font-bold text-sm hover:bg-ink-700 btn-fx"
        >
          Buka kalender lengkap <FiArrowRight aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

export default BookingCalendarSection;
