'use client';

import { useEffect } from 'react';
import StatusPage, { btnPrimary } from '@/components/ui/StatusPage';
import './globals.css';

/**
 * Batas galat terakhir: dipakai bila layout utama sendiri gagal dirender, sehingga harus membawa <html> dan <body>.
 * Memakai tautan biasa (<a>) karena router Next.js mungkin ikut rusak.
 */
export default function GlobalError({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="id">
      <body className="bg-bg text-ink-900 font-body antialiased min-h-screen">
        <StatusPage code={500} digest={error?.digest}>
          <button type="button" onClick={() => reset()} className={`${btnPrimary} cursor-pointer`}>
            Muat ulang
          </button>
        </StatusPage>
      </body>
    </html>
  );
}
