'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import {
  FiArrowRight, FiCalendar, FiCamera, FiCheck, FiChevronDown, FiCopy, FiExternalLink, FiGlobe, FiGrid,
  FiImage, FiShare2, FiStar, FiTag, FiX,
} from 'react-icons/fi';
import { SiInstagram, SiTiktok, SiWhatsapp } from 'react-icons/si';
import { useModal } from '@/components/ui/ModalProvider';
import { safeUrl } from '@/lib/appUrls';
import { siteUrl, isLocalHost, ROOT_DOMAIN } from '@/lib/domains';

const ICONS = {
  camera: FiCamera, calendar: FiCalendar, image: FiImage, ticket: FiTag,
  star: FiStar, globe: FiGlobe, whatsapp: SiWhatsapp, link: FiExternalLink,
};

// Di bio.memoribox.id, jalur relatif ("/jadwal", "/paket/limited") menuju situs utama.
const resolveHref = (url) => {
  const safe = safeUrl(url);
  return safe.startsWith('/') && !isLocalHost() ? siteUrl('', safe) : safe;
};

// keepalive agar hitungan klik tetap terkirim walau halaman langsung berpindah.
const trackClick = (linkId) => {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !key || !linkId) return;
  try {
    fetch(`${base}/rest/v1/rpc/track_link_click`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({ p_link_id: String(linkId) }),
    }).catch(() => {});
  } catch {
    // pelacakan bersifat opsional
  }
};

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-700';

function LinkCard({ item, preview = false }) {
  const href = resolveHref(item.url);
  const external = /^https?:/i.test(href);
  const Icon = ICONS[item.icon] || FiExternalLink;
  const featured = Boolean(item.isHighlighted);
  const newTab = item.openNewTab !== false || external;

  return (
    <a
      href={href}
      target={newTab ? '_blank' : '_self'}
      rel="noopener noreferrer"
      onClick={() => !preview && trackClick(item.id)}
      className={`group flex items-center gap-4 rounded-sm p-4 min-h-[76px] border transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 ${FOCUS} ${
        featured
          ? 'bg-yellow-500 border-yellow-500 text-ink-900 hover:bg-yellow-400'
          : 'bg-white border-line text-ink-900 hover:border-ink-900'
      }`}
    >
      <span className={`size-12 shrink-0 rounded-sm flex items-center justify-center overflow-hidden ${featured ? 'bg-white/70' : 'bg-yellow-100 text-yellow-800'}`}>
        {item.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.logoUrl} alt="" loading="lazy" width="48" height="48" className="w-full h-full object-contain p-2" />
        ) : (
          <Icon size={20} aria-hidden="true" />
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="font-heading font-semibold text-[15px] leading-snug truncate">{item.title}</span>
          {item.badge && (
            <span className={`shrink-0 rounded-xs px-2 py-0.5 text-xs font-bold ${featured ? 'bg-ink-900 text-white' : 'bg-yellow-100 text-yellow-800'}`}>
              {item.badge}
            </span>
          )}
        </span>
        {item.subtitle && <span className={`block text-sm leading-snug mt-0.5 truncate ${featured ? 'text-ink-900/75' : 'text-ink-500'}`}>{item.subtitle}</span>}
      </span>

      <span
        className={`size-8 shrink-0 rounded-sm flex items-center justify-center transition-colors ${
          featured ? 'bg-white/60 group-hover:bg-white' : 'bg-bg group-hover:bg-yellow-500 group-hover:text-ink-900'
        }`}
        aria-hidden="true"
      >
        {external ? <FiExternalLink size={14} /> : <FiArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />}
      </span>
      {newTab && <span className="sr-only">(membuka tab baru)</span>}
    </a>
  );
}

function QrModal({ url, onClose }) {
  const [src, setSrc] = useState('');
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // clipboard tidak tersedia
    }
  };
  React.useEffect(() => {
    let ignore = false;
    import('qrcode')
      .then((QR) => QR.toDataURL(url, { margin: 1, width: 260 }))
      .then((data) => !ignore && setSrc(data))
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [url]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h3 className="font-heading font-bold text-lg text-ink-900">QR code halaman ini</h3>
        <button type="button" onClick={() => onClose()} className="size-11 -mr-2 flex items-center justify-center rounded-sm text-ink-700 hover:bg-yellow-50" aria-label="Tutup">
          <FiX className="text-xl" />
        </button>
      </div>
      <div className="flex justify-center">
        <div className="bg-white p-3 rounded-sm border border-line size-56 flex items-center justify-center">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt={`QR code ${url}`} width="208" height="208" />
          ) : (
            <span className="text-sm text-ink-500">Memuat…</span>
          )}
        </div>
      </div>
      <p className="text-center text-sm text-ink-500 break-all">{url}</p>
      <button
        type="button"
        onClick={copyLink}
        className="h-12 rounded-sm bg-yellow-500 text-ink-900 font-bold text-sm flex items-center justify-center gap-2 hover:bg-yellow-400 active:bg-yellow-600 transition-colors"
      >
        {copied ? <FiCheck /> : <FiCopy />}
        <span aria-live="polite">{copied ? 'Tersalin' : 'Salin link'}</span>
      </button>
    </div>
  );
}

/** Logo/foto profil. next/image hanya untuk berkas lokal; alamat luar memakai <img> agar tidak galat bila host belum diizinkan. */
function Avatar({ src, alt }) {
  const url = src || '/logo.png';
  return (
    <div className="relative w-56 h-20">
      {url.startsWith('/') ? (
        <Image src={url} alt={alt} fill sizes="224px" className="object-contain" priority />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={alt} className="absolute inset-0 w-full h-full object-contain" />
      )}
    </div>
  );
}

/** `preview` dipakai pratinjau di admin: tinggi mengikuti pembungkus (bukan layar) dan klik tidak dicatat. */
export function LinkTreeView({ profile, links, preview = false }) {
  const { open } = useModal();
  const [openSections, setOpenSections] = useState({});
  const [copied, setCopied] = useState(false);

  const sections = useMemo(() => {
    const groups = [];
    let current = null;
    links
      .filter((l) => l.isActive !== false)
      .forEach((item) => {
        if (item.type === 'header') {
          current = { header: item, links: [] };
          groups.push(current);
        } else {
          if (!current) {
            current = { header: null, links: [] };
            groups.push(current);
          }
          current.links.push(item);
        }
      });
    return groups;
  }, [links]);

  const isOpen = (h) => openSections[h.id] ?? h.defaultOpen !== false;
  const shareUrl = () => (isLocalHost() ? window.location.href : siteUrl('link'));

  const share = async () => {
    const url = shareUrl();
    if (navigator.share) {
      try {
        await navigator.share({ title: profile.name, text: profile.bio, url });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // clipboard tidak tersedia
    }
  };

  const socials = (profile.socials || []).filter((s) => s.url?.trim());
  const concierge = profile.concierge || {};
  const pill = `inline-flex items-center gap-1.5 h-11 px-4 rounded-sm text-sm font-bold text-ink-900 bg-white border border-ink-300 hover:bg-yellow-50 hover:border-ink-900 transition-colors ${FOCUS}`;

  return (
    <div className={`public-scope relative isolate overflow-hidden ${preview ? 'min-h-full' : 'min-h-screen'} bg-white text-ink-900 flex flex-col`}>
      <header className="w-full max-w-md mx-auto px-5 pt-5 flex items-center justify-end gap-2">
        <button type="button" onClick={() => open((close) => <QrModal url={shareUrl()} onClose={close} />, { size: 'sm' })} className={pill} aria-label="Tampilkan QR code">
          <FiGrid size={15} /> QR
        </button>
        <button type="button" onClick={share} className={pill}>
          {copied ? <FiCheck size={15} className="text-success" /> : <FiShare2 size={15} />}
          <span aria-live="polite">{copied ? 'Tersalin' : 'Bagikan'}</span>
        </button>
      </header>

      <main className="w-full max-w-md mx-auto px-5 pt-5 pb-10 flex-1">
        <section className="anim-rise flex flex-col items-center text-center mb-9">
          <Avatar src={profile.avatarUrl} alt={profile.name || 'MemoriBox'} />

          <h1 className="mt-5 text-2xl font-extrabold tracking-tight font-heading leading-snug text-balance">
            {profile.name}
            {profile.verified === true && (
              <span className="inline-flex align-middle ml-2 size-5 rounded-xs bg-yellow-500 text-ink-900 items-center justify-center" title="Terverifikasi">
                <FiCheck size={12} strokeWidth={3} aria-hidden="true" />
                <span className="sr-only">Terverifikasi</span>
              </span>
            )}
          </h1>
          {profile.handle && (
            <p className="mt-1 text-sm font-medium text-ink-500">{profile.handle}</p>
          )}
          {profile.bio && <p className="text-[15px] text-ink-700 mt-4 max-w-xs leading-relaxed">{profile.bio}</p>}

          {socials.length > 0 && (
            <div className="flex items-center justify-center gap-2.5 mt-6">
              {socials.map((s) => (
                <a
                  key={s.platform}
                  href={resolveHref(s.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={s.label || s.platform}
                  className={`size-11 rounded-sm bg-white border border-ink-300 text-ink-900 flex items-center justify-center transition-colors hover:bg-yellow-400 hover:border-yellow-400 ${FOCUS}`}
                >
                  {s.platform === 'instagram' && <SiInstagram size={17} />}
                  {s.platform === 'tiktok' && <SiTiktok size={16} />}
                  {s.platform === 'whatsapp' && <SiWhatsapp size={17} />}
                  {s.platform === 'website' && <FiGlobe size={17} />}
                </a>
              ))}
            </div>
          )}
        </section>

        <div className="space-y-7">
          {sections.length === 0 ? (
            <div className="rounded-sm border border-dashed border-ink-300 bg-bg py-12 px-6 text-center">
              <p className="text-sm font-semibold text-ink-700">Belum ada tautan aktif</p>
              <p className="text-sm text-ink-500 mt-1">Tautan akan tampil di sini setelah ditambahkan.</p>
            </div>
          ) : (
            sections.map((group, i) => {
              if (!group.header) {
                return (
                  <div key={`g-${i}`} className="space-y-3">
                    {group.links.map((l) => <LinkCard key={l.id} item={l} preview={preview} />)}
                  </div>
                );
              }
              const dropdown = group.header.sectionType === 'dropdown';
              const expanded = dropdown ? isOpen(group.header) : true;
              const panelId = `sec-${group.header.id}`;
              const label = 'text-xs font-semibold uppercase tracking-[0.16em] text-ink-500';
              return (
                <section key={group.header.id}>
                  {dropdown ? (
                    <button
                      type="button"
                      onClick={() => setOpenSections((prev) => ({ ...prev, [group.header.id]: !isOpen(group.header) }))}
                      aria-expanded={expanded}
                      aria-controls={panelId}
                      className={`w-full flex items-center gap-3 min-h-11 text-left rounded-lg ${FOCUS}`}
                    >
                      <span className={label}>{group.header.title}</span>
                      <span className="h-px flex-1 bg-line" />
                      <FiChevronDown size={16} aria-hidden="true" className={`text-ink-500 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 min-h-11">
                      <h2 className={label}>{group.header.title}</h2>
                      <span className="h-px flex-1 bg-line" />
                    </div>
                  )}
                  <div id={panelId} className="grid transition-[grid-template-rows] duration-200 ease-out" style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}>
                    <div className="overflow-hidden -mx-1 px-1" inert={!expanded}>
                      <div className="space-y-3 pt-2 pb-1">
                        {group.links.length === 0 ? (
                          <p className="text-sm text-ink-500 py-3 text-center">Belum ada tautan di bagian ini.</p>
                        ) : (
                          group.links.map((l) => <LinkCard key={l.id} item={l} preview={preview} />)
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              );
            })
          )}
        </div>

        {concierge.show !== false && concierge.buttonUrl && (
          <section className="mt-10 rounded-sm bg-yellow-100 border border-line text-ink-900 p-6">
            <div className="relative">
              <h2 className="font-heading font-bold text-lg leading-snug">{concierge.title}</h2>
              {concierge.subtitle && <p className="text-sm text-ink-700 mt-1.5 leading-relaxed">{concierge.subtitle}</p>}
              <a
                href={resolveHref(concierge.buttonUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex items-center justify-center gap-2 h-12 px-6 rounded-sm bg-yellow-500 text-ink-900 hover:bg-yellow-400 active:bg-yellow-600 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-500"
              >
                {concierge.buttonText || 'Hubungi'} <FiArrowRight size={15} aria-hidden="true" />
                <span className="sr-only">(membuka tab baru)</span>
              </a>
            </div>
          </section>
        )}
      </main>

      <footer className="pb-8 text-center">
        <a href={siteUrl('')} className="inline-flex items-center min-h-11 px-3 text-sm font-medium text-ink-500 hover:text-ink-900 transition-colors">
          {ROOT_DOMAIN}
        </a>
      </footer>
    </div>
  );
}

export default LinkTreeView;
