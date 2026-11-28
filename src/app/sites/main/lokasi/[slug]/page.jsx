import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FiArrowRight, FiCheck, FiClock, FiMapPin } from 'react-icons/fi';
import { SiWhatsapp } from 'react-icons/si';
import { siteUrl } from '@/lib/domains';
import SiteShell from '@/components/landing/SiteShell';
import Breadcrumb from '@/components/landing/Breadcrumb';
import Reveal from '@/components/landing/Reveal';
import { getOfflineLocation, getOfflineLocations, getSiteProfile } from '@/lib/publicData';
import { mapsLink, statusLabel } from '@/lib/offlineLocations';
import { waUrl } from '@/lib/siteProfile';
import { jsonLdString } from '@/lib/jsonLd';

export const revalidate = 300;

const TILT = ['-rotate-[1.6deg]', 'rotate-[1.2deg]', 'rotate-[0.8deg]', '-rotate-[1deg]'];

export async function generateStaticParams() {
  return (await getOfflineLocations()).map((l) => ({ slug: l.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const loc = await getOfflineLocation(slug);
  if (!loc) return { title: 'Lokasi tidak ditemukan' };

  const title = `${loc.title}${loc.city ? ` – ${loc.city}` : ''} | Memoribox Offline`;
  const description =
    loc.description ||
    `Photobooth Memoribox di ${loc.partner || loc.title}${loc.city ? `, ${loc.city}` : ''}. Lihat alamat, jam buka, dan petunjuk arah.`;
  const url = siteUrl('', `/lokasi/${loc.slug}`);

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, images: [{ url: loc.image_url, alt: loc.title }] },
    twitter: { title, description, images: [loc.image_url] },
  };
}

/** Foto bergaya polaroid dengan selotip; miring sedikit dan menegak saat di-hover. */
function Polaroid({ src, alt, tilt, className = '', priority = false, sizes, caption }) {
  return (
    <figure className={`relative bg-white p-2.5 pb-10 sm:p-3 sm:pb-12 shadow-float border border-ink-900/10 rounded-xs transition-transform duration-300 spring hover:rotate-0 hover:-translate-y-1 ${tilt} ${className}`}>
      <span aria-hidden="true" className="absolute -top-3 left-1/2 -translate-x-1/2 h-6 w-16 bg-yellow-300/80 -rotate-3" />
      <div className="relative aspect-4/3 overflow-hidden bg-yellow-50">
        <Image src={src} alt={alt} fill priority={priority} sizes={sizes} className="object-cover" />
      </div>
      {caption && <figcaption className="absolute inset-x-3 bottom-3 text-xs font-bold uppercase tracking-[0.2em] text-ink-500 truncate">{caption}</figcaption>}
    </figure>
  );
}

export default async function LocationProfilePage({ params }) {
  const { slug } = await params;
  const [loc, profile] = await Promise.all([getOfflineLocation(slug), getSiteProfile()]);
  if (!loc) notFound();

  const place = [loc.address, loc.city].filter(Boolean).join(', ');
  const mapQuery = place || `${loc.partner} ${loc.title} ${loc.city}`.trim();
  const embed = `https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=16&output=embed`;
  const wa = waUrl({ whatsapp: loc.whatsapp || profile.whatsapp }, `Halo MemoriBox, saya ingin bertanya tentang photobooth di ${loc.title}.`);
  const side = loc.photos[0];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: loc.title,
    image: loc.image_url,
    url: siteUrl('', `/lokasi/${loc.slug}`),
    ...(loc.description && { description: loc.description }),
    ...(place && {
      address: {
        '@type': 'PostalAddress',
        streetAddress: loc.address || undefined,
        addressLocality: loc.city || undefined,
        addressCountry: 'ID',
      },
    }),
  };

  return (
    <SiteShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />

      {/* Hero putih: judul besar di kiri, foto polaroid bertumpuk di kanan; kuning hanya sebagai aksen */}
      <section className="relative bg-white text-ink-900 pt-28 md:pt-36 pb-14 md:pb-20 overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <Breadcrumb className="-mt-2 mb-8" items={[{ label: 'Beranda', href: '/' }, { label: 'Lokasi', href: '/#lokasi' }, { label: loc.title }]} />

          <div className="grid lg:grid-cols-12 gap-12 lg:gap-8 items-center">
            <div className="lg:col-span-6">
              <p className="anim-pop inline-flex items-center gap-2 bg-ink-900 text-yellow-500 text-xs font-bold tracking-wide px-3 py-1.5 rounded-xs rotate-2">
                {statusLabel(loc.status)}
                {loc.partner && <span className="text-yellow-500/70">· {loc.partner}</span>}
              </p>
              <h1 style={{ animationDelay: '90ms' }} className="anim-pop mt-5 font-heading font-extrabold tracking-[-0.04em] leading-[0.98] text-5xl sm:text-6xl lg:text-7xl text-balance">
                {loc.title}
              </h1>
              {place && (
                <p style={{ animationDelay: '170ms' }} className="anim-pop mt-5 flex items-start gap-2 text-lg font-medium">
                  <FiMapPin className="mt-1.5 shrink-0" aria-hidden="true" /> {place}
                </p>
              )}
              {loc.description && (
                <p style={{ animationDelay: '240ms' }} className="anim-pop mt-4 max-w-lg text-ink-700 leading-relaxed whitespace-pre-line">
                  {loc.description}
                </p>
              )}

              <div style={{ animationDelay: '320ms' }} className="anim-pop mt-8 flex flex-wrap gap-3">
                <a
                  href={mapsLink(loc)}
                  target="_blank"
                  rel="noreferrer"
                  className="hidden md:inline-flex items-center justify-center gap-2 h-12 px-7 rounded-sm bg-yellow-500 text-ink-900 font-bold text-sm hover:bg-yellow-400 active:bg-yellow-600 btn-fx"
                >
                  Petunjuk Arah <FiArrowRight aria-hidden="true" />
                </a>
                {wa && (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-sm border border-ink-300 text-ink-900 font-bold text-sm hover:bg-yellow-50 hover:border-ink-900 active:bg-yellow-100 btn-fx"
                  >
                    <SiWhatsapp aria-hidden="true" /> Tanya via WhatsApp
                  </a>
                )}
              </div>
            </div>

            <div style={{ animationDelay: '200ms' }} className="anim-pop lg:col-span-6 relative mx-auto w-full max-w-xl lg:max-w-none">
              <span aria-hidden="true" className="absolute right-0 top-6 bottom-0 w-[70%] bg-yellow-200 rounded-sm -rotate-3" />
              <Polaroid
                src={loc.image_url}
                alt={loc.title}
                tilt="rotate-[2.5deg]"
                priority
                sizes="(max-width: 1024px) 90vw, 560px"
                caption={loc.city || loc.title}
                className="w-[88%] ml-auto"
              />
              {side && (
                <Polaroid
                  src={side}
                  alt={`${loc.title} foto tambahan`}
                  tilt="-rotate-[5deg]"
                  sizes="260px"
                  className="absolute -bottom-10 -left-1 sm:-left-6 w-[44%] hidden sm:block"
                />
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white pt-12 md:pt-16 pb-16 md:pb-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-16 md:space-y-24">
          {/* Fasilitas dan jam operasional */}
          {(loc.facilities.length > 0 || loc.hours.length > 0) && (
            <div className="grid lg:grid-cols-12 gap-8 lg:gap-12">
              {loc.facilities.length > 0 && (
                <Reveal className={loc.hours.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'}>
                  <h2 className="font-heading font-bold text-3xl sm:text-4xl tracking-tight text-ink-900">Yang bisa kamu dapatkan di sini</h2>
                  <ul className="mt-7 grid sm:grid-cols-2 gap-3">
                    {loc.facilities.map((f) => (
                      <li key={f} className="flex items-center gap-3 bg-bg border border-line rounded-sm p-4 font-semibold text-ink-900 card-fx">
                        <span className="size-8 shrink-0 rounded-full bg-yellow-500 flex items-center justify-center" aria-hidden="true">
                          <FiCheck />
                        </span>
                        {f}
                      </li>
                    ))}
                  </ul>
                </Reveal>
              )}
              {loc.hours.length > 0 && (
                <Reveal className={loc.facilities.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'} delay={120}>
                  <div className="h-full bg-bg text-ink-900 border border-line border-t-4 border-t-yellow-500 rounded-sm p-7 sm:p-9">
                    <h2 className="flex items-center gap-2.5 font-heading font-bold text-2xl">
                      <FiClock aria-hidden="true" /> Jam operasional
                    </h2>
                    <ul className="mt-6 divide-y divide-ink-900/15">
                      {loc.hours.map((h) => (
                        <li key={h} className="py-3 font-medium">
                          {h}
                        </li>
                      ))}
                    </ul>
                  </div>
                </Reveal>
              )}
            </div>
          )}

          {/* Foto lokasi */}
          {loc.photos.length > 0 && (
            <div>
              <Reveal>
                <h2 className="font-heading font-bold text-3xl sm:text-4xl tracking-tight text-ink-900">Intip suasananya</h2>
              </Reveal>
              <ul className="mt-9 grid grid-cols-2 md:grid-cols-3 gap-x-5 gap-y-9 sm:gap-x-6">
                {loc.photos.map((u, i) => (
                  <Reveal as="li" key={u} delay={i * 80}>
                    <Polaroid src={u} alt={`${loc.title} foto ${i + 1}`} tilt={TILT[i % 4]} sizes="(max-width: 768px) 50vw, 360px" />
                  </Reveal>
                ))}
              </ul>
            </div>
          )}

          {/* Peta lokasi dengan blok kuning di belakangnya */}
          <Reveal>
            <h2 className="font-heading font-bold text-3xl sm:text-4xl tracking-tight text-ink-900">Cara menuju ke sini</h2>
            <div className="mt-8 rounded-sm overflow-hidden border border-ink-900/10 bg-yellow-100 shadow-[10px_10px_0_var(--color-yellow-200)]">
              <iframe
                title={`Peta ${loc.title}`}
                src={embed}
                loading="lazy"
                className="w-full h-80 lg:h-[26rem] border-0"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>
            {/* Di layar kecil, tombol arah ada tepat di bawah peta */}
            <a
              href={mapsLink(loc)}
              target="_blank"
              rel="noreferrer"
              className="md:hidden mt-9 flex items-center justify-center gap-2 h-12 w-full rounded-sm bg-yellow-500 text-ink-900 font-bold text-sm hover:bg-yellow-400 active:bg-yellow-600 btn-fx"
            >
              Petunjuk Arah <FiArrowRight aria-hidden="true" />
            </a>
          </Reveal>
        </div>
      </section>

      {/* Ajakan penutup */}
      <section className="bg-bg border-t border-line text-ink-900">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 md:py-16 text-center">
          <h2 className="font-heading font-bold text-3xl sm:text-5xl tracking-tight leading-[1.05] text-balance">Mau Memoribox hadir di acaramu?</h2>
          <p className="mt-4 text-ink-700 leading-relaxed">Cek tanggal yang masih kosong, lalu pilih paket yang cocok.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/jadwal" className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-sm bg-yellow-500 text-ink-900 font-bold text-sm hover:bg-yellow-400 active:bg-yellow-600 btn-fx">
              Cek jadwal <FiArrowRight aria-hidden="true" />
            </Link>
            <Link href="/#paket" className="inline-flex items-center justify-center h-12 px-7 rounded-sm border border-ink-300 text-ink-900 font-bold text-sm hover:bg-yellow-50 hover:border-ink-900 active:bg-yellow-100 btn-fx">
              Lihat paket
            </Link>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
