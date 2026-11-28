'use client';

import { useEffect, useRef } from 'react';

// Penjaga perubahan belum disimpan. Halaman yang punya isian (Invoice, Bagi Hasil) mendaftarkan fungsi pemeriksa lewat
// useUnsavedGuard; AdminPanel menanyakan hasUnsavedChanges() sebelum pindah tab, dan browser menampilkan peringatan
// bawaan saat tab ditutup atau dimuat ulang. Hanya satu penjaga aktif pada satu waktu (satu tab admin tampil sekaligus).
let registered = null;

export const hasUnsavedChanges = () => {
  try {
    return Boolean(registered && registered());
  } catch {
    return false;
  }
};

/** `dirty` boleh berupa boolean atau fungsi yang mengembalikan boolean (dibaca saat dibutuhkan, selalu nilai terbaru). */
export function useUnsavedGuard(dirty) {
  const ref = useRef(dirty);

  useEffect(() => {
    ref.current = dirty;
  }, [dirty]);

  useEffect(() => {
    const check = () => (typeof ref.current === 'function' ? Boolean(ref.current()) : Boolean(ref.current));
    registered = check;
    const onBeforeUnload = (e) => {
      if (!check()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      if (registered === check) registered = null;
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);
}
