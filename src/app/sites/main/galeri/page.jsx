import React from 'react';
import { siteUrl } from '@/lib/domains';
import SiteShell from '@/components/landing/SiteShell';
import GalleryGrid from '@/components/landing/GalleryGrid';
import Breadcrumb from '@/components/landing/Breadcrumb';
import { getGallery } from '@/lib/publicData';

export const revalidate = 300;

export const metadata = {
  title: 'Galeri Foto Photobooth',
  description:
    'Lihat koleksi foto dari berbagai acara yang pernah ditangani MemoriBox: pernikahan, wisuda, ulang tahun, dan acara korporat.',
  alternates: {
    canonical: siteUrl('', '/galeri'),
  },
  openGraph: {
    title: 'Galeri Foto Photobooth – MemoriBox.id',
    description: 'Koleksi hasil foto photobooth dari berbagai acara yang pernah ditangani MemoriBox.',
    url: siteUrl('', '/galeri'),
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Galeri Foto – MemoriBox',
      },
    ],
  },
  twitter: {
    title: 'Galeri Foto Photobooth – MemoriBox.id',
    description: 'Koleksi hasil foto photobooth dari berbagai acara yang pernah ditangani MemoriBox.',
    images: ['/og-image.png'],
  },
};

export default async function GaleriPage() {
  const gallery = await getGallery();

  return (
    <SiteShell showGallery={gallery.length > 0}>
      <section className="pt-28 md:pt-32 pb-16 md:pb-24 bg-white min-h-[70vh]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 text-center">
          <Breadcrumb className="-mt-2 mb-6 text-left" items={[{ label: 'Beranda', href: '/' }, { label: 'Galeri' }]} />
          <span className="inline-block -rotate-2 bg-yellow-500 text-ink-900 text-xs font-bold uppercase tracking-[0.14em] px-3 py-1.5 rounded-xs">Galeri</span>
          <h1 className="mt-4 font-heading font-bold text-3xl sm:text-5xl text-ink-900 tracking-tight">
            Hasil foto MemoriBox
          </h1>
          <div className="mt-10 text-left">
            <GalleryGrid gallery={gallery} />
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
