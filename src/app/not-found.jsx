import Link from 'next/link';
import StatusPage, { btnPrimary, btnOutline } from '@/components/ui/StatusPage';

export const metadata = { title: 'Halaman tidak ditemukan', robots: { index: false, follow: false } };

export default function NotFound() {
  return (
    <StatusPage code={404}>
      <Link href="/" className={btnPrimary}>
        Kembali ke beranda
      </Link>
      <Link href="/jadwal" className={btnOutline}>
        Cek jadwal
      </Link>
    </StatusPage>
  );
}
