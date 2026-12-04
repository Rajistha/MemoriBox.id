'use client';

import React, { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FiMenu, FiX, FiChevronDown } from 'react-icons/fi';
import { useWhatsApp } from './SiteProfileContext';
import WhatsAppModal from './WhatsAppModal';

// Hash URL (#galeri, dst.) dibaca sebagai sumber eksternal agar menu aktif ikut berubah saat tautan jangkar diklik.
const subscribeHash = (cb) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};
const getHash = () => window.location.hash;
const getServerHash = () => '';

// Tautan memakai jalur absolut ("/#...") agar berfungsi juga dari halaman paket dan jadwal.
export function Navbar({ packages = [], showGallery = true }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuClosing, setMenuClosing] = useState(false);
  const closeTimer = useRef(null);

  // Menutup laci menu dengan animasi keluar (tetap terpasang 220 ms) lalu benar-benar dilepas.
  const closeMenu = useCallback(() => {
    setMenuClosing(true);
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      setMenuOpen(false);
      setMenuClosing(false);
    }, 220);
  }, []);

  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const [pkgOpen, setPkgOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pkgRef = useRef(null);
  const pathname = usePathname();
  const hash = useSyncExternalStore(subscribeHash, getHash, getServerHash);
  const { openWhatsApp } = useWhatsApp();

  const pkgItems = [
    ...packages.map((p) => ({ label: p.label, href: `/paket/${p.id}` })),
    { label: 'Kalkulator Paket', href: '/kalkulator' },
  ];

  const links = [
    { label: 'Beranda', href: '/#beranda' },
    { label: 'Paket', children: pkgItems },
    { label: 'Cek Jadwal', href: '/jadwal' },
    { label: 'Promo', href: '/promo' },
    ...(showGallery ? [{ label: 'Galeri', href: '/galeri' }] : []),
  ];

  // Di puncak halaman bilah besar dan polos; setelah di-scroll mengecil dan diberi garis bawah.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Tutup dropdown saat klik di luar atau menekan Esc; tutup drawer dengan Esc.
  useEffect(() => {
    if (!pkgOpen && !menuOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setPkgOpen(false);
        if (menuOpen) closeMenu();
      }
    };
    const onDown = (e) => {
      if (pkgOpen && pkgRef.current && !pkgRef.current.contains(e.target)) setPkgOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [pkgOpen, menuOpen, closeMenu]);

  // Menu aktif: halaman sendiri (Cek Jadwal, Paket) atau jangkar di beranda (Beranda tanpa hash).
  const isActive = (l) => {
    if (l.children) return pathname.startsWith('/paket') || pathname === '/kalkulator';
    if (l.href === '/jadwal') return pathname === '/jadwal';
    if (l.href === '/promo') return pathname.startsWith('/promo');
    if (l.href === '/galeri') return pathname.startsWith('/galeri');
    if (pathname !== '/') return false;
    return hash === '' || hash === '#beranda';
  };

  const handleContact = () => {
    closeMenu();
    openWhatsApp(<WhatsAppModal defaultMessage="Halo Memoribox, saya ingin berkonsultasi tentang photobooth untuk acara saya." />);
  };

  // Garis bawah kuning tepat di bawah teks: muncul saat hover dan tetap tampil pada menu aktif.
  const linkCls =
    "relative inline-flex items-center h-11 text-base font-medium text-ink-700 hover:text-ink-900 after:content-[''] after:absolute after:inset-x-0 after:bottom-2 after:h-0.5 after:bg-yellow-500 after:origin-left after:scale-x-0 after:transition-transform after:duration-300 hover:after:scale-x-100";
  const activeCls = 'text-ink-900 font-semibold after:scale-x-100';
  const ctaCls =
    'inline-flex items-center justify-center h-10 px-5 rounded-sm bg-yellow-500 text-ink-900 font-bold text-sm hover:bg-yellow-400 active:bg-yellow-600 btn-fx';

  return (
    // Bilah penuh yang menempel di atas. Di puncak: besar tanpa garis. Setelah scroll: mengecil dan bergaris tipis di bawah.
    <header className={`fixed top-0 inset-x-0 z-40 bg-white border-b transition-colors duration-300 ${scrolled ? 'border-line' : 'border-transparent'}`}>
      <div className={`max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-6 transition-[height] duration-300 ${scrolled ? 'h-16 md:h-[72px]' : 'h-[76px] md:h-24'}`}>
        <Link href="/" className={`relative block shrink-0 transition-[width,height] duration-300 ${scrolled ? 'w-36 h-10 md:w-44 md:h-12' : 'w-40 h-11 md:w-52 md:h-14'}`} aria-label="Memoribox beranda">
          <Image src="/logo.png" alt="Memoribox" fill priority sizes="208px" className="object-contain object-left" />
        </Link>

        <nav className="hidden lg:flex items-center gap-10" aria-label="Navigasi utama">
          {links.map((l) =>
            l.children ? (
              <div
                key={l.label}
                ref={pkgRef}
                className="relative"
                onMouseEnter={() => setPkgOpen(true)}
                onMouseLeave={() => setPkgOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setPkgOpen((v) => !v)}
                  aria-expanded={pkgOpen}
                  aria-haspopup="menu"
                  className={`${linkCls} gap-1 ${pkgOpen || isActive(l) ? activeCls : ''}`}
                >
                  {l.label}
                  <FiChevronDown className={`transition-transform ${pkgOpen ? 'rotate-180' : ''}`} />
                </button>
                {pkgOpen && (
                  <div className="absolute left-0 top-full">
                    <div role="menu" className="w-60 rounded-sm bg-white border border-line shadow-card py-1">
                      {l.children.map((c) => (
                        <Link
                          key={c.href}
                          href={c.href}
                          role="menuitem"
                          onClick={() => setPkgOpen(false)}
                          className="flex items-center min-h-11 px-4 text-sm font-medium text-ink-900 hover:bg-yellow-50"
                        >
                          {c.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link key={l.href} href={l.href} aria-current={isActive(l) ? 'page' : undefined} className={`${linkCls} ${isActive(l) ? activeCls : ''}`}>
                {l.label}
              </Link>
            )
          )}
        </nav>

        <div className="flex items-center gap-2">
          <button type="button" onClick={handleContact} className={`${ctaCls} hidden sm:inline-flex h-9! px-4! text-[13px]! lg:h-10! lg:px-5! lg:text-sm!`}>
            Hubungi Kami
          </button>
          <button
            type="button"
            onClick={() => { setMenuClosing(false); setMenuOpen(true); }}
            className="lg:hidden size-11 -mr-2 flex items-center justify-center rounded-sm text-ink-900 hover:bg-yellow-50"
            aria-label="Buka menu"
            aria-expanded={menuOpen}
          >
            <FiMenu className="text-2xl" />
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className={`absolute inset-0 bg-ink-900/40 ${menuClosing ? 'anim-fade-out' : 'anim-fade-in'}`} onClick={closeMenu} />
          <div className={`absolute top-0 right-0 bottom-0 w-72 max-w-[85vw] bg-white border-l border-line flex flex-col p-5 ${menuClosing ? 'anim-drawer-out' : 'anim-drawer-in'}`}>
            <div className="flex items-center justify-between pb-4 border-b border-line">
              <span className="font-heading font-bold text-ink-900">Menu</span>
              <button
                type="button"
                onClick={closeMenu}
                className="size-11 -mr-2 flex items-center justify-center rounded-sm text-ink-700 hover:bg-yellow-50"
                aria-label="Tutup menu"
              >
                <FiX className="text-xl" />
              </button>
            </div>
            <nav className="flex flex-col py-3 flex-1 overflow-y-auto" aria-label="Navigasi seluler">
              {links.map((l, idx) =>
                l.children ? (
                  <div key={l.label} style={{ animationDelay: `${120 + idx * 55}ms` }} className="anim-item-in border-b border-line/60 py-1">
                    <p className="px-2 min-h-11 flex items-center text-xs font-bold uppercase tracking-wider text-ink-500">{l.label}</p>
                    {l.children.map((c) => (
                      <Link
                        key={c.href}
                        href={c.href}
                        onClick={closeMenu}
                        className="pl-5 pr-2 min-h-11 flex items-center text-base font-semibold text-ink-900"
                      >
                        {c.label}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={closeMenu}
                    style={{ animationDelay: `${120 + idx * 55}ms` }}
                    className={`anim-item-in px-2 min-h-12 flex items-center text-base font-semibold text-ink-900 border-b border-line/60 ${isActive(l) ? 'bg-yellow-50 border-l-4 border-l-yellow-500' : ''}`}
                  >
                    {l.label}
                  </Link>
                )
              )}
            </nav>
            <button type="button" onClick={handleContact} style={{ animationDelay: `${120 + links.length * 55}ms` }} className={`anim-item-in ${ctaCls} h-12 w-full`}>
              Hubungi Kami
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

export default Navbar;
