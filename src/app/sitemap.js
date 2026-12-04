import { headers } from 'next/headers';
import { getPackages, getOfflineLocations, getPromoPosters } from '@/lib/publicData';
import { siteUrl, SUBDOMAIN_LABEL, ROOT_DOMAIN } from '@/lib/domains';

// Hanya alamat halaman nyata (tanpa fragmen "#"); paket mengikuti data dari admin.
export default async function sitemap() {
  const base = siteUrl('');
  const linkBase = siteUrl('link');
  const now = new Date();

  // Sitemap hanya boleh memuat alamat di host yang sama. Di bio.<domain> hanya halaman bio-link.
  const host = ((await headers()).get('host') || '').split(':')[0];
  if (host === `${SUBDOMAIN_LABEL.link}.${ROOT_DOMAIN}`) {
    return [{ url: linkBase, lastModified: now, changeFrequency: 'weekly', priority: 1.0 }];
  }
  const bioSameHost = new URL(linkBase).host === new URL(base).host; // mode alias jalur (domain sementara)
  const [packages, locations, promos] = await Promise.all([getPackages(), getOfflineLocations(), getPromoPosters()]);

  return [
    // Halaman utama
    { url: base, lastModified: now, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${base}/jadwal`, lastModified: now, changeFrequency: 'daily', priority: 0.8 },
    { url: `${base}/galeri`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${base}/promo`, lastModified: now, changeFrequency: 'daily', priority: 0.7 },
    { url: `${base}/kalkulator`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },

    // Halaman detail paket (satu per paket, priority tinggi karena landing produk)
    ...packages.map((p) => ({
      url: `${base}/paket/${p.id}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    })),

    // Halaman tersendiri tiap poster promo
    ...promos.map((p) => ({ url: `${base}/promo/${p.id}`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 })),

    // Halaman profil lokasi offline (satu per lokasi)
    ...locations.map((l) => ({
      url: `${base}/lokasi/${l.slug}`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.6,
    })),

    // Halaman bio-link (subdomain bio.memoribox.id)
    ...(bioSameHost ? [{ url: linkBase, lastModified: now, changeFrequency: 'weekly', priority: 0.5 }] : []),
  ];
}
