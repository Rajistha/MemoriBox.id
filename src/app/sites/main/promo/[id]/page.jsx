import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FiArrowLeft, FiCalendar, FiExternalLink, FiMapPin, FiNavigation } from 'react-icons/fi';
import { siteUrl } from '@/lib/domains';
import SiteShell from '@/components/landing/SiteShell';
import Breadcrumb from '@/components/landing/Breadcrumb';
import { getPromoPosterById, getOfflineLocations } from '@/lib/publicData';
import { mapsLink } from '@/lib/offlineLocations';
import { PROMO_STATUS_LABEL } from '@/lib/promoPosters';

// ISR: disegarkan tiap 5 menit.
export const revalidate = 300;

const BADGE = {
  active: 'bg-yellow-500 text-ink-900',
  soon: 'bg-white text-ink-900 border border-ink-300',
  ended: 'bg-bg text-ink-700 border border-line',
};

export async function generateMetadata({ params }) {
  const { id } = await params;
  const promo = await getPromoPosterById(id);
  if (!promo) return { title: 'Promo tidak ditemukan' };

  const title = `${promo.title} – Promo MemoriBox`;
  const description = [promo.description, promo.period, promo.location].filter(Boolean).join(' · ');
  return {
    title,
    description,
    alternates: { canonical: siteUrl('', `/promo/${id}`) },
    openGraph: {
      title: `${title} | MemoriBox.id`,
      description,
      url: siteUrl('', `/promo/${id}`),
      images: [{ url: promo.imageUrl, alt: promo.title }],
    },
    twitter: { title: `${title} | MemoriBox.id`, description, images: [promo.imageUrl] },
  };
}

/** Halaman tersendiri untuk satu poster promo: gambar utuh, periode, dan lokasi. */
export default async function PromoDetailPage({ params }) {
  const { id } = await params;
  const promo = await getPromoPosterById(id);
  if (!promo) notFound();

  // Cocokkan teks lokasi promo dengan lokasi offline (nama lokasi atau mitra) agar bisa mengarah ke profil lengkapnya.
  const norm = (v) => String(v || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const placeText = norm(promo.location);
  const matched = placeText
    ? (await getOfflineLocations()).find((l) => [l.title, l.partner].map(norm).some((n) => n && (placeText.includes(n) || n.includes(placeText))))
    : null;
  const mapHref = matched ? mapsLink(matched) : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(promo.location)}`;

  return (
    <SiteShell>
      <section className="pt-28 md:pt-32 pb-16 md:pb-24 bg-white min-h-[70vh]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <Breadcrumb className="-mt-2 mb-6" items={[{ label: 'Beranda', href: '/' }, { label: 'Promo', href: '/promo' }, { label: promo.title }]} />

          <div className="grid gap-8 md:grid-cols-2 md:items-start">
            <div className="relative bg-white p-3 border border-line shadow-card rounded-xs">
              <div className="relative w-full aspect-4/5 bg-bg">
                <Image src={promo.imageUrl} alt={promo.title} fill priority sizes="(max-width: 768px) 92vw, 460px" className="object-contain" />
              </div>
            </div>

            <div className="min-w-0">
              <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${BADGE[promo.status] || BADGE.active}`}>{PROMO_STATUS_LABEL[promo.status]}</span>
              <h1 className="mt-3 font-heading font-bold text-3xl sm:text-4xl text-ink-900 tracking-tight wrap-break-word">{promo.title}</h1>
              {promo.description && <p className="mt-3 text-base leading-relaxed text-ink-700 wrap-break-word whitespace-pre-line">{promo.description}</p>}

              <dl className="mt-6 space-y-3 text-sm text-ink-700">
                <div className="flex items-start gap-3">
                  <dt className="sr-only">Periode</dt>
                  <FiCalendar className="mt-0.5 shrink-0 text-yellow-800" aria-hidden="true" />
                  <dd className="min-w-0">{promo.period}</dd>
                </div>
                {promo.location && (
                  <div className="flex items-start gap-3">
                    <dt className="sr-only">Lokasi</dt>
                    <FiMapPin className="mt-0.5 shrink-0 text-yellow-800" aria-hidden="true" />
                    <dd className="min-w-0 wrap-break-word">{promo.location}</dd>
                  </div>
                )}
              </dl>

              {promo.location && (
                <div className="mt-6 flex flex-wrap gap-3">
                  {matched && (
                    <Link href={`/lokasi/${matched.slug}`} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-yellow-500 px-5 text-sm font-bold text-ink-900 hover:bg-yellow-400 transition">
                      <FiMapPin aria-hidden="true" /> Info detail lokasi
                    </Link>
                  )}
                  <a href={mapHref} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-5 text-sm font-bold transition ${matched ? 'border border-ink-300 bg-white text-ink-900 hover:border-yellow-500' : 'bg-yellow-500 text-ink-900 hover:bg-yellow-400'}`}>
                    <FiNavigation aria-hidden="true" /> Buka di peta <FiExternalLink aria-hidden="true" className="size-3.5" />
                  </a>
                </div>
              )}

              <Link href="/promo" className="mt-8 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-yellow-800 hover:underline">
                <FiArrowLeft aria-hidden="true" /> Semua promo
              </Link>
            </div>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
