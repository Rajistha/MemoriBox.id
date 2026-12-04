import React from 'react';
import { siteUrl } from '@/lib/domains';
import SiteShell from '@/components/landing/SiteShell';
import PromoPosterGrid from '@/components/landing/PromoPosterGrid';
import Breadcrumb from '@/components/landing/Breadcrumb';
import { getPromoPosters } from '@/lib/publicData';

// ISR: daftar promo disegarkan tiap 5 menit.
export const revalidate = 300;

export const metadata = {
  title: 'Promo Photobooth & Photobox',
  description: 'Kumpulan poster promo MemoriBox yang sedang berlangsung, lengkap dengan periode dan lokasi (tempat atau cabang).',
  alternates: {
    canonical: siteUrl('', '/promo'),
  },
  openGraph: {
    title: 'Promo Photobooth & Photobox – MemoriBox.id',
    description: 'Promo MemoriBox yang sedang berlangsung beserta periode dan lokasinya.',
    url: siteUrl('', '/promo'),
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Promo – MemoriBox' }],
  },
  twitter: {
    title: 'Promo Photobooth & Photobox – MemoriBox.id',
    description: 'Promo MemoriBox yang sedang berlangsung beserta periode dan lokasinya.',
    images: ['/og-image.png'],
  },
};

export default async function PromoPage() {
  const promos = await getPromoPosters();

  return (
    <SiteShell>
      <section className="pt-28 md:pt-32 pb-16 md:pb-24 bg-white min-h-[70vh]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 text-center">
          <Breadcrumb className="-mt-2 mb-6 text-left" items={[{ label: 'Beranda', href: '/' }, { label: 'Promo' }]} />
          <span className="inline-block -rotate-2 bg-yellow-500 text-ink-900 text-xs font-bold uppercase tracking-[0.14em] px-3 py-1.5 rounded-xs">Promo</span>
          <h1 className="mt-4 font-heading font-bold text-3xl sm:text-5xl text-ink-900 tracking-tight">Promo MemoriBox</h1>
          <p className="mt-4 max-w-xl mx-auto text-ink-700 text-balance">Cek periode dan lokasi tiap promo sebelum booking.</p>
          <div className="mt-12 text-left">
            <PromoPosterGrid promos={promos} />
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
