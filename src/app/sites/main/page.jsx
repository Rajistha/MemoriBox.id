import React from 'react';
import { siteUrl } from '@/lib/domains';
import SiteShell from '@/components/landing/SiteShell';
import Hero from '@/components/landing/Hero';
import Services from '@/components/landing/Services';
import GalleryCarousel from '@/components/landing/GalleryCarousel';
import FlyerShowcase from '@/components/landing/FlyerShowcase';
import PromoPopup from '@/components/landing/PromoPopup';
import PricePackages from '@/components/landing/PricePackages';
import BookingCalendarSection from '@/components/landing/BookingCalendarSection';
import OfflineLocations from '@/components/landing/OfflineLocations';
import ClientMarquee from '@/components/landing/ClientMarquee';
import ReviewSlider from '@/components/landing/ReviewSlider';
import FaqSection from '@/components/landing/FaqSection';
import { getLandingData } from '@/lib/publicData';
import { jsonLdString } from '@/lib/jsonLd';
import { startFrom } from '@/lib/pricelistDefaults';
import { waUrl } from '@/lib/siteProfile';

// Incremental Static Regeneration (ISR): data publik disegarkan tiap 5 menit.
export const revalidate = 300;

export const metadata = {
  title: 'Sewa Photobooth & Photobox Terbaik – Jabodetabek & Bali',
  description:
    'Sewa photobooth & photobox untuk pernikahan, wisuda, dan acara korporat. Cetak foto instan di lokasi, foto digital via QR, dan antrean digital cerdas. Pesan sekarang!',
  alternates: {
    canonical: siteUrl(''),
  },
  openGraph: {
    title: 'MemoriBox.id – Sewa Photobooth & Smart Queue',
    description:
      'Photobooth profesional untuk pernikahan, wisuda, dan acara korporat. Cetak instan, QR digital, antrian cerdas.',
    url: siteUrl(''),
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'MemoriBox – Photobooth & Smart Queue',
      },
    ],
  },
  twitter: {
    title: 'MemoriBox.id – Sewa Photobooth & Smart Queue',
    description:
      'Photobooth profesional untuk pernikahan, wisuda, dan acara korporat. Cetak instan, QR digital, antrian cerdas.',
    images: ['/og-image.png'],
  },
};

export default async function MainPage() {
  const { packages, gallery, flyers, reviews, logos, offline, profile } = await getLandingData();

  // Data terstruktur (JSON-LD) agar mesin pencari dan asisten AI memahami siapa MemoriBox, apa layanannya, dan berapa harganya.
  const base = siteUrl('');
  const sameAs = [profile.instagram && `https://instagram.com/${profile.instagram}`, profile.tiktok && `https://tiktok.com/@${profile.tiktok}`].filter(Boolean);
  const wa = waUrl(profile);
  const graph = [
    {
      '@type': ['Organization', 'LocalBusiness'],
      '@id': `${base}/#org`,
      name: profile.name || 'MemoriBox',
      url: base,
      logo: `${base}/logo.png`,
      image: `${base}/og-image.png`,
      description: 'Sewa photobooth dan photobox untuk pernikahan, wisuda, dan acara perusahaan. Cetak instan di lokasi, foto digital lewat QR.',
      ...(profile.area && { areaServed: profile.area }),
      ...(profile.address && { address: { '@type': 'PostalAddress', streetAddress: profile.address, addressCountry: 'ID' } }),
      ...(profile.email && { email: profile.email }),
      ...(profile.phoneDisplay && { telephone: profile.phoneDisplay }),
      ...(sameAs.length > 0 && { sameAs }),
      ...(wa && { contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', url: wa, availableLanguage: 'id' } }),
    },
    { '@type': 'WebSite', '@id': `${base}/#website`, url: base, name: 'MemoriBox.id', inLanguage: 'id-ID', publisher: { '@id': `${base}/#org` } },
    ...packages.map((p) => ({
      '@type': 'Service',
      name: p.label,
      description: p.tagline || undefined,
      provider: { '@id': `${base}/#org` },
      url: `${base}/paket/${p.id}`,
      offers: { '@type': 'Offer', priceCurrency: 'IDR', price: startFrom(p), availability: 'https://schema.org/InStock', url: `${base}/paket/${p.id}` },
    })),
    ...((profile.faqs || []).length > 0
      ? [{ '@type': 'FAQPage', mainEntity: profile.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }]
      : []),
  ];

  return (
    <SiteShell showGallery={gallery.length > 0}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString({ '@context': 'https://schema.org', '@graph': graph }) }} />
      <PromoPopup />
      <Hero
        gallery={gallery}
        logos={logos}
        points={profile.highlights}
        mosaic={profile.heroMosaic}
        eyebrow="Photobooth & Photobox"
        area={profile.area}
      />
      <OfflineLocations locations={offline} />
      <GalleryCarousel gallery={gallery} />
      <FlyerShowcase flyers={flyers} />
      <ClientMarquee logos={logos} />
      <PricePackages packages={packages} />
      <BookingCalendarSection />
      <Services services={profile.services} />
      <ReviewSlider reviews={reviews} />
      <FaqSection faqs={profile.faqs} />
    </SiteShell>
  );
}
