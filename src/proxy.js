import { NextResponse } from 'next/server';
import { isAliasHostname, isLegacyHost, legacyRedirectUrl, siteUrl, ROOT_DOMAIN, SUBDOMAIN_LABEL } from '@/lib/domains';
import { updateSession } from '@/lib/supabase/proxy';

// Ranah internal (folder sites/<nama>). Label subdomainnya ada di SUBDOMAIN_LABEL (bio-link memakai subdomain 'bio').
const SUBDOMAINS = ['queue', 'live', 'link', 'app'];
const LOCAL_APP_PATHS = ['/sesi', '/queue', '/short'];

export async function proxy(request) {
  const url = request.nextUrl.clone();
  const host = (request.headers.get('host') || '').split(':')[0];
  let path = url.pathname;

  // 1. Folder internal tidak boleh diakses langsung dari luar
  if (path === '/sites' || path.startsWith('/sites/')) {
    return new NextResponse('Not Found', { status: 404 });
  }

  // Host lama (domain sementara) dialihkan permanen ke domain baru setelah ROOT_DOMAIN diganti ke domain .id.
  if (isLegacyHost(host)) {
    const moved = legacyRedirectUrl(path, request.nextUrl.search);
    if (moved) return NextResponse.redirect(moved, 308);
  }

  // Di domain utama, alamat admin ("memoribox.id/admin", "/spanel", "/login") dialihkan ke app.<domain> agar tidak berakhir 404.
  // Hanya berlaku di mode subdomain sungguhan (bukan localhost, *.vercel.app, atau domain sementara yang memakai alias jalur).
  if (host === ROOT_DOMAIN && !isAliasHostname(host)) {
    const adminPrefix = ['/admin', '/spanel'].find((p) => path === p || path.startsWith(p + '/'));
    if (adminPrefix) return NextResponse.redirect(`${siteUrl('app', path.slice(adminPrefix.length) || '/')}${request.nextUrl.search}`, 308);
    if (path === '/login') return NextResponse.redirect(`${siteUrl('app', '/login')}${request.nextUrl.search}`, 308);
  }

  // Alamat lama link.<domain> dialihkan permanen ke bio.<domain>.
  if (host === `link.${ROOT_DOMAIN}`) {
    const target = request.nextUrl.clone();
    target.host = `${SUBDOMAIN_LABEL.link}.${ROOT_DOMAIN}`;
    target.port = '';
    return NextResponse.redirect(target, 308);
  }

  // www.<domain> dialihkan ke domain utama agar tidak ada konten ganda.
  if (host === `www.${ROOT_DOMAIN}`) {
    const target = request.nextUrl.clone();
    target.host = ROOT_DOMAIN;
    target.port = '';
    return NextResponse.redirect(target, 308);
  }

  // Admin hanya di app.memoribox.id: alamat lama spanel.* dialihkan ke app.* dengan jalur yang sama.
  if (host.startsWith('spanel.')) {
    const target = request.nextUrl.clone();
    target.host = host.replace(/^spanel\./, 'app.');
    target.port = '';
    return NextResponse.redirect(target, 308);
  }

  // 2. Tentukan ranah dari subdomain (memoribox.id atau *.localhost)
  // Dicocokkan PERSIS dengan <nama>.<domain induk> atau <nama>.localhost, bukan sekadar berawalan, agar host asing tidak ikut diarahkan.
  let site = SUBDOMAINS.find((name) => host === `${SUBDOMAIN_LABEL[name]}.${ROOT_DOMAIN}` || host === `${SUBDOMAIN_LABEL[name]}.localhost`);

  // 3. Mode localhost tanpa subdomain: alias path untuk memudahkan development
  // Alamat *.vercel.app tidak punya subdomain, jadi memakai alias jalur seperti localhost.
  const isLocal = isAliasHostname(host);
  if (!site && isLocal) {
    if (path === '/admin' || path.startsWith('/admin/') || path === '/spanel' || path.startsWith('/spanel/')) {
      site = 'app';
      path = path.replace(/^\/(admin|spanel)/, '') || '/';
    } else if (path === '/queue') {
      site = 'app';
      path = '/queue';
    } else if (path.startsWith('/queue/')) {
      site = 'queue';
      path = path.replace(/^\/queue/, '') || '/';
    } else if (path === '/antrian' || path.startsWith('/antrian/')) {
      site = 'queue';
      path = path.replace(/^\/antrian/, '') || '/';
    } else if (path.startsWith('/crew-sesi/')) {
      site = 'live';
      path = '/crew/' + path.replace(/^\/crew-sesi\//, '');
    } else if (path.startsWith('/crew/')) {
      site = 'live';
      path = path;
    } else if (path.startsWith('/live-sesi/')) {
      site = 'live';
      path = path.replace(/^\/live-sesi/, '') || '/';
    } else if (path.startsWith('/live/')) {
      site = 'live';
      path = path.replace(/^\/live/, '') || '/';
    } else if (LOCAL_APP_PATHS.some((p) => path === p || path.startsWith(p + '/'))) {
      site = 'app';
    } else if (path === '/bio' || path === '/links' || path === '/linktree') {
      site = 'link';
      path = '/';
    }
  }

  site = site || 'main';
  url.pathname = '/sites/' + site + (path === '/' ? '' : path);

  let response = NextResponse.rewrite(url);

  // 4. Sesi Supabase, gerbang login, dan header noindex untuk ranah admin
  if (site === 'app') {
    const session = await updateSession(request, response);
    response = session.response;
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');

    const redirectTo = (pathname, search = '') => {
      const target = request.nextUrl.clone();
      target.pathname = pathname;
      target.search = search;
      const res = NextResponse.redirect(target);
      res.headers.set('X-Robots-Tag', 'noindex, nofollow');
      return res;
    };
    const loginPath = isLocal ? '/admin/login' : '/login';

    // Produksi tanpa konfigurasi Supabase: tutup panel, jangan biarkan terbuka tanpa login.
    if (!session.configured && process.env.NODE_ENV === 'production') {
      return new NextResponse('Konfigurasi server belum lengkap.', {
        status: 503,
        headers: { 'X-Robots-Tag': 'noindex, nofollow' },
      });
    }

    if (session.configured) {
      // Wajib login: tanpa sesi valid, halaman selain /login dialihkan ke login dengan tujuan asal (?next=).
      if (!session.user && path !== '/login') {
        const original = request.nextUrl.pathname + request.nextUrl.search;
        return redirectTo(loginPath, `?next=${encodeURIComponent(original)}`);
      }
      // Sudah login: halaman login tidak berguna, langsung ke beranda panel.
      if (session.user && path === '/login') {
        return redirectTo(isLocal ? '/admin' : '/');
      }
    }
  }
  return response;
}

// Next.js 16: berkas proxy.js (pengganti middleware.js) memakai ekspor `proxy`.
export default proxy;

export const config = {
  // Lewati api, aset Next, dan semua berkas statis (berekstensi)
  matcher: ['/((?!api|_next/static|_next/image|.*\\..*).*)'],
};
