// Peta domain Memoribox. Domain induk dari NEXT_PUBLIC_ROOT_DOMAIN (bawaan memoribox.rajistha.my.id; ganti ke memoribox.id bila domain .id sudah aktif).
//   memoribox.id        landing publik + shortlink
//   app.memoribox.id    seluruh admin (wajib login)
//   bio.memoribox.id    halaman bio-link publik (menu Tautan; folder internal sites/link)
//   live.memoribox.id   halaman sesi pelanggan (countdown & album) + input kru sesi
//   queue.memoribox.id  antrean pelanggan, layar TV, kios QR, terminal kru
export const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN || 'memoribox.rajistha.my.id';

// Domain yang diperlakukan seperti *.vercel.app: tanpa subdomain, memakai alias jalur (/admin, /queue, /live, /bio).
// Hapus entri ini setelah domain .id dengan subdomain sungguhan aktif.
const PATH_ALIAS_DOMAINS = ['memoribox.rajistha.my.id'];

// Host tanpa subdomain sungguhan (localhost, *.vercel.app, dan PATH_ALIAS_DOMAINS) memakai alias jalur: /admin, /queue, /bio, dst.
export const isAliasHostname = (host) =>
  ['localhost', '127.0.0.1'].includes(host) || /\.vercel\.app$/.test(host || '') || PATH_ALIAS_DOMAINS.includes(host);

// Domain sementara sebelum memoribox.id aktif. Setelah ROOT_DOMAIN diganti ke domain .id, alamat lama (QR booth, tautan
// yang sudah dikirim ke pelanggan) dialihkan permanen (308) ke alamat setara di domain baru oleh proxy.js.
export const LEGACY_HOSTS = ['memoribox.rajistha.my.id'];

export const isLegacyHost = (host) => LEGACY_HOSTS.includes(host);

// Alamat baru untuk jalur alias lama ("/admin/x" -> app.<domain>/x, "/queue/slug" -> queue.<domain>/slug, dst.).
// Mengembalikan null bila domain induk masih domain sementara (belum ada yang perlu dialihkan).
export const legacyRedirectUrl = (pathname, search = '') => {
  if (PATH_ALIAS_DOMAINS.includes(ROOT_DOMAIN)) return null;
  const rest = (prefix) => pathname.slice(prefix.length) || '/';
  const to = (sub, path) => `${siteUrl(sub, path)}${search}`;
  const starts = (prefix) => pathname === prefix || pathname.startsWith(prefix + '/');

  if (starts('/admin')) return to('app', rest('/admin'));
  if (starts('/spanel')) return to('app', rest('/spanel'));
  if (pathname === '/queue' || starts('/short') || starts('/sesi')) return to('app', pathname);
  if (starts('/queue')) return to('queue', rest('/queue'));
  if (starts('/antrian')) return to('queue', rest('/antrian'));
  if (starts('/crew-sesi')) return to('live', '/crew' + rest('/crew-sesi'));
  if (starts('/crew')) return to('live', pathname);
  if (starts('/live-sesi')) return to('live', rest('/live-sesi'));
  if (starts('/live')) return to('live', rest('/live'));
  if (['/bio', '/links', '/linktree'].includes(pathname)) return to('link', '/');
  return to('', pathname);
};

export const isLocalHost = () => typeof window !== 'undefined' && isAliasHostname(window.location.hostname);

const ALIAS_PREFIX = { app: '/admin', queue: '/queue', live: '/live', link: '/bio' };

// Nama ranah internal -> label subdomain. Ranah 'link' (bio-link) tampil di subdomain 'bio'.
export const SUBDOMAIN_LABEL = { app: 'app', queue: 'queue', live: 'live', link: 'bio' };

// Mode alias jalur: ranah dipetakan ke awalan jalur pada domain induk, bukan subdomain.
export const siteUrl = (sub, path = '') =>
  PATH_ALIAS_DOMAINS.includes(ROOT_DOMAIN)
    ? `https://${ROOT_DOMAIN}${sub ? ALIAS_PREFIX[sub] : ''}${path}`
    : `https://${sub ? `${SUBDOMAIN_LABEL[sub] || sub}.` : ''}${ROOT_DOMAIN}${path}`;
