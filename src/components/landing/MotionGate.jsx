'use client';

import { useEffect } from 'react';

/**
 * Menjeda animasi yang berulang terus-menerus (marquee logo/ulasan/mosaik, maskot melayang, tombol WhatsApp) selama
 * elemennya berada di luar layar. Tanpa ini semua animasi tetap berjalan sambil pengguna scroll, memperberat GPU/CPU
 * dan membuat scroll patah-patah di perangkat yang lebih lemah. Tidak mengubah tampilan: animasi lanjut saat elemen terlihat.
 */
const SELECTOR = '.marquee-track, .anim-float, .anim-nudge';

export default function MotionGate() {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          entry.target.dataset.offscreen = entry.isIntersecting ? 'false' : 'true';
        });
      },
      { rootMargin: '160px' },
    );

    const watch = () => document.querySelectorAll(SELECTOR).forEach((el) => io.observe(el));
    watch();
    // Elemen yang dirender belakangan (mis. daftar yang baru memuat data) ikut diamati.
    const later = setTimeout(watch, 1500);

    return () => {
      clearTimeout(later);
      io.disconnect();
    };
  }, []);

  return null;
}
