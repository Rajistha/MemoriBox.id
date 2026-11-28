import { headers } from 'next/headers';
import { siteUrl, SUBDOMAIN_LABEL, ROOT_DOMAIN } from '@/lib/domains';

// robots.txt mengikuti host yang diminta, karena satu aplikasi melayani beberapa subdomain:
//   app/queue/live  -> tertutup total (admin dan halaman bertoken, bukan untuk mesin pencari)
//   bio             -> boleh diindeks, sitemap sendiri
//   domain utama    -> boleh diindeks kecuali jalur alias admin/antrean (aktif selama masih memakai domain sementara)
export default async function robots() {
  const host = ((await headers()).get('host') || '').split(':')[0];
  const label = (key) => `${SUBDOMAIN_LABEL[key]}.${ROOT_DOMAIN}`;

  if ([label('app'), label('queue'), label('live')].includes(host)) {
    return { rules: [{ userAgent: '*', disallow: '/' }] };
  }

  if (host === label('link')) {
    return {
      rules: [{ userAgent: '*', allow: '/' }],
      sitemap: `${siteUrl('link')}/sitemap.xml`,
      host: siteUrl('link'),
    };
  }

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/spanel', '/queue', '/antrian', '/live', '/live-sesi', '/crew', '/crew-sesi', '/api/'],
      },
    ],
    sitemap: `${siteUrl('')}/sitemap.xml`,
    host: siteUrl(''),
  };
}
