'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import StatusPage, { btnPrimary, btnOutline } from '@/components/ui/StatusPage';

/** Batas galat tingkat halaman (500): pesan ramah, kode kesalahan untuk laporan, dan tombol coba lagi. */
export default function ErrorPage({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusPage code={500} digest={error?.digest}>
      <button type="button" onClick={() => reset()} className={`${btnPrimary} cursor-pointer`}>
        Coba lagi
      </button>
      <Link href="/" className={btnOutline}>
        Ke beranda
      </Link>
    </StatusPage>
  );
}
