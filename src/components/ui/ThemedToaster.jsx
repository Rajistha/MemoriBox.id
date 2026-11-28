'use client';

import React from 'react';
import { Toaster } from 'react-hot-toast';

/**
 * Satu-satunya pemasangan <Toaster> di aplikasi, agar semua toast (admin, antrean, kru) memakai tampilan yang sama
 * dan tidak ada yang tampil dengan gaya bawaan pustaka. Warna, garis, dan sudut mengikuti token tema yang sedang aktif.
 */
export default function ThemedToaster() {
  return (
    <Toaster
      position="top-center"
      toastOptions={{
        duration: 3500,
        style: {
          background: 'var(--color-surface)',
          color: 'var(--color-ink-900)',
          border: '1px solid var(--color-line)',
          boxShadow: 'var(--shadow-card)',
          fontSize: '13px',
          fontWeight: '600',
          borderRadius: 'var(--radius-sm)',
        },
        success: { iconTheme: { primary: 'var(--color-success)', secondary: 'var(--color-surface)' } },
        error: { duration: 5000, iconTheme: { primary: 'var(--color-danger)', secondary: 'var(--color-surface)' } },
      }}
    />
  );
}
