// Peta domain Memoribox. Domain induk dari NEXT_PUBLIC_ROOT_DOMAIN (bawaan memoribox.rajistha.my.id; ganti ke memoribox.id bila domain .id sudah aktif).
//   memoribox.id        landing publik + shortlink
//   app.memoribox.id    seluruh admin (wajib login)
//   link.memoribox.id   halaman bio-link publik (menu Tautan)
//   live.memoribox.id   halaman sesi pelanggan (countdown & album) + input kru sesi
//   queue.memoribox.id  antrean pelanggan, layar TV, kios QR, terminal kru
export const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN || 'memoribox.rajistha.my.id';

// Domain yang diperlakukan seperti *.vercel.app: tanpa subdomain, memakai alias jalur (/admin, /queue, /live, /bio).
// Hapus entri ini setelah domain .id dengan subdomain sungguhan aktif.
const PATH_ALIAS_DOMAINS = ['memoribox.rajistha.my.id'];

// Host tanpa subdomain sungguhan (localhost, *.vercel.app, dan PATH_ALIAS_DOMAINS) memakai alias jalur: /admin, /queue, /bio, dst.
export const isAliasHostname = (host) =>
  ['localhost', '127.0.0.1'].includes(host) || /\.vercel\.app$/.test(host || '') || PATH_ALIAS_DOMAINS.includes(host);

export const isLocalHost = () => typeof window !== 'undefined' && isAliasHostname(window.location.hostname);

const ALIAS_PREFIX = { app: '/admin', queue: '/queue', live: '/live', link: '/bio' };

// Mode alias jalur: ranah dipetakan ke awalan jalur pada domain induk, bukan subdomain.
export const siteUrl = (sub, path = '') =>
  PATH_ALIAS_DOMAINS.includes(ROOT_DOMAIN)
    ? `https://${ROOT_DOMAIN}${sub ? ALIAS_PREFIX[sub] : ''}${path}`
    : `https://${sub ? `${sub}.` : ''}${ROOT_DOMAIN}${path}`;
