import React from 'react';
import { siteUrl } from '@/lib/domains';
import SiteShell from '@/components/landing/SiteShell';
import AvailabilityBoard from '@/components/landing/AvailabilityBoard';
import Breadcrumb from '@/components/landing/Breadcrumb';
import { getBookedEvents, getGallery } from '@/lib/publicData';

export const revalidate = 300;

export const metadata = {
  title: 'Cek Ketersediaan Tanggal',
  description:
    'Cek tanggal yang masih tersedia untuk sewa photobooth MemoriBox di Jabodetabek dan Bali. Pesan sebelum tanggal favorit Anda terisi.',
  alternates: {
    canonical: siteUrl('', '/jadwal'),
  },
  openGraph: {
    title: 'Cek Ketersediaan Tanggal – MemoriBox.id',
    description: 'Cek tanggal yang masih tersedia untuk sewa photobooth di Jabodetabek dan Bali.',
    url: siteUrl('', '/jadwal'),
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Cek Jadwal – MemoriBox',
      },
    ],
  },
  twitter: {
    title: 'Cek Ketersediaan Tanggal – MemoriBox.id',
    description: 'Cek tanggal yang masih tersedia untuk sewa photobooth di Jabodetabek dan Bali.',
    images: ['/og-image.png'],
  },
};

export default async function JadwalPage() {
  const [bookedEvents, gallery] = await Promise.all([getBookedEvents(), getGallery(1)]);

  return (
    <SiteShell showGallery={gallery.length > 0}>
      <section className="pt-28 md:pt-32 pb-16 md:pb-24 bg-gray-50 min-h-[70vh]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 text-center">
          <Breadcrumb className="-mt-2 mb-6 text-left" items={[{ label: 'Beranda', href: '/' }, { label: 'Cek Jadwal' }]} />
          <span className="inline-block -rotate-2 bg-yellow-500 text-ink-900 text-xs font-bold uppercase tracking-[0.14em] px-3 py-1.5 rounded-xs">Ketersediaan</span>
          <h1 className="mt-4 font-heading font-bold text-3xl sm:text-5xl text-ink-900 tracking-tight">
            Cek tanggal acara
          </h1>
          <div className="mt-10 text-left">
            <AvailabilityBoard events={bookedEvents} />
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
