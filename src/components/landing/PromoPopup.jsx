/* eslint-disable @next/next/no-img-element */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FiX, FiCopy, FiMapPin, FiCalendar } from 'react-icons/fi';
import { supabase } from '@/lib/supabase';
import { POPUP_KEY, POSTER_KEY, DEFAULT_PROMO_BODY, activePoster, normalizePopups, pickActivePopup } from '@/lib/landingPopups';
import { formatDate } from '@/lib/utils';
import { normalizePromoPoster, promoStatus, periodLabel } from '@/lib/promoPosters';
import ThemedToaster from '@/components/ui/ThemedToaster';

const CLOSED_KEY = 'memoribox_popup_closed';
const SUPPRESS_MS = 12 * 60 * 60 * 1000; // hanya setelah "Jangan tampilkan lagi": popup yang sama tidak muncul 12 jam
const SHOW_DELAY = 2500;

// Hanya URL gambar dari Supabase Storage atau berkas lokal yang dimuat.
const isAllowedImage = (u) => {
  if (!u || typeof u !== 'string') return false;
  if (u.startsWith('/')) return true;
  try {
    const { protocol, hostname } = new URL(u);
    return protocol === 'https:' && hostname.endsWith('.supabase.co');
  } catch {
    return false;
  }
};

const isHttp = (v) => /^https?:\/\/\S+$/i.test(v || '');

const todayJakarta = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });

const readClosed = () => {
  try {
    return JSON.parse(window.localStorage.getItem(CLOSED_KEY) || 'null');
  } catch {
    return null;
  }
};
const writeClosed = (id) => {
  try {
    window.localStorage.setItem(CLOSED_KEY, JSON.stringify({ id, until: Date.now() + SUPPRESS_MS }));
  } catch {
    // Penyimpanan diblokir: popup tetap berfungsi, hanya tidak diingat.
  }
};

function CloseButton({ onClose, className = '' }) {
  return (
    <button
      type="button"
      onClick={onClose}
      autoFocus
      // Gaya stiker: bulat kuning, garis tebal, bayangan keras; berputar dan membesar saat disentuh.
      className={`group size-11 rounded-full bg-yellow-500 text-ink-900 border-2 border-ink-900 shadow-[2px_3px_0_var(--color-ink-900)] flex items-center justify-center cursor-pointer transition-all duration-300 spring hover:rotate-90 hover:scale-110 hover:bg-yellow-400 active:scale-95 active:translate-x-px active:translate-y-px active:shadow-none motion-reduce:transition-none motion-reduce:hover:rotate-0 ${className}`}
      aria-label="Tutup popup"
    >
      <FiX className="text-xl" strokeWidth={3.5} aria-hidden="true" />
    </button>
  );
}

/** Kotak centang "Jangan tampilkan lagi": bila dicentang, menutup popup menyembunyikannya 12 jam. */
function DontShowCheck({ checked, onChange, className = '' }) {
  return (
    // Tampilan kecil; area sentuh tetap ±44px berkat pseudo-elemen yang memperluas label.
    <label className={`relative flex items-center gap-2 min-h-8 cursor-pointer select-none text-xs font-semibold text-ink-900 before:content-[''] before:absolute before:-inset-y-1.5 before:inset-x-0 ${className}`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-yellow-500 cursor-pointer" />
      Jangan tampilkan lagi
    </label>
  );
}

function PosterView({ poster, onClose, dontShow, onDontShow }) {
  const hasCaption = Boolean(poster.title || poster.body || poster.period || poster.location);
  const img = <img src={poster.imageUrl} alt={poster.title || 'Poster promosi MemoriBox'} className={`block w-auto h-auto max-w-full ${hasCaption ? 'max-h-[72dvh]' : 'max-h-[80dvh]'} object-contain`} />;
  return (
    <div className="relative w-fit max-w-[min(90vw,40rem)]">
      {/* Kertas tempel: bingkai putih, sedikit miring, dengan selotip di atasnya. */}
      <div className="relative -rotate-2 bg-white p-2 sm:p-3 rounded-xs border border-line shadow-float">
        <span aria-hidden="true" className="absolute -top-3 left-1/2 -translate-x-1/2 h-6 w-20 bg-yellow-300/80 rotate-3 z-10" />
        {isHttp(poster.linkUrl) ? (
          <a href={poster.linkUrl} target="_blank" rel="noopener noreferrer" className="block" aria-label="Buka tautan promosi">
            {img}
          </a>
        ) : poster.linkUrl?.startsWith('/') ? (
          // Poster dari halaman Promo: mengarah ke halaman promo di situs sendiri (tab yang sama).
          <a href={poster.linkUrl} className="block" aria-label="Lihat semua promo">
            {img}
          </a>
        ) : (
          img
        )}
        {hasCaption && (
          <div className="px-2 pt-3 pb-1 text-center">
            {poster.title && <p className="font-heading font-bold text-lg text-ink-900 wrap-break-word">{poster.title}</p>}
            {poster.body && <p className="mt-1 text-sm leading-relaxed text-ink-700 wrap-break-word">{poster.body}</p>}
            {poster.period && (
              <p className="mt-2 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-ink-900 wrap-break-word">
                <FiCalendar className="shrink-0 text-yellow-800" aria-hidden="true" /> {poster.period}
              </p>
            )}
            {poster.location && (
              <p className="mt-1 block text-sm font-semibold text-ink-900 wrap-break-word"><span className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-ink-900 wrap-break-word">
                <FiMapPin className="shrink-0 text-yellow-800" aria-hidden="true" /> {poster.location}
              </span></p>
            )}
          </div>
        )}
      </div>
      <CloseButton onClose={onClose} className="absolute -top-3 -right-3" />
      <DontShowCheck checked={dontShow} onChange={onDontShow} className="mt-5 mx-auto w-fit rounded-full bg-white border border-line px-3 shadow-card" />
    </div>
  );
}

function PromoView({ promo, today, onClose, dontShow, onDontShow }) {
  const endsToday = promo.endDate && promo.endDate === today;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(promo.code);
      toast.success('Kode tersalin');
    } catch {
      toast.error('Gagal menyalin. Salin kode secara manual.');
    }
  };

  return (
    <div className="relative w-full md:max-w-md bg-white rounded-t-2xl md:rounded-2xl shadow-card p-5 sm:p-6 max-h-[90dvh] overflow-y-auto">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-yellow-800">Promo</p>
          <h2 className="mt-1 font-heading font-bold text-xl text-ink-900 wrap-break-word">{promo.title}</h2>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {endsToday && <span className="text-xs font-semibold text-ink-500">Berakhir hari ini</span>}
          <CloseButton onClose={onClose} />
        </div>
      </div>

      {promo.discountText && <p className="mt-4 font-heading font-bold text-3xl text-ink-900 wrap-break-word">{promo.discountText}</p>}

      <p className="mt-3 text-sm leading-relaxed text-ink-700 wrap-break-word">{promo.body || DEFAULT_PROMO_BODY}</p>
      {promo.endDate && <p className="mt-2 text-xs text-ink-500">Promo berlaku sampai {formatDate(promo.endDate, { shortMonth: true })}</p>}

      {promo.code && (
        <>
          <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-line bg-bg px-4 min-h-11">
            <span className="font-bold text-ink-900 tracking-wide break-all">{promo.code}</span>
            <button type="button" onClick={copy} className="shrink-0 min-h-11 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-700 hover:text-ink-900 cursor-pointer" aria-label={`Salin kode ${promo.code}`}>
              <FiCopy aria-hidden="true" /> Salin
            </button>
          </div>
          <button type="button" onClick={copy} className="mt-3 w-full min-h-12 rounded-lg bg-yellow-500 hover:bg-yellow-400 text-ink-900 font-bold text-sm transition-colors cursor-pointer">
            {promo.buttonText || 'Pakai promo'}
          </button>
        </>
      )}
      <DontShowCheck checked={dontShow} onChange={onDontShow} className="mt-2 justify-center" />
    </div>
  );
}

/**
 * Popup iklan di landing: poster gambar (didahulukan) atau promo. Dimuat dari sisi client agar perubahan admin langsung terlihat
 * (tidak menunggu ISR). Bisa ditutup (X, Esc, klik latar; muncul lagi saat dimuat ulang) dan punya kotak centang "Jangan tampilkan lagi" (bila dicentang saat ditutup, tersembunyi 12 jam).
 */
export function PromoPopup() {
  const [item, setItem] = useState(null); // { kind: 'poster' | 'promo', id, data }
  const [visible, setVisible] = useState(false);
  const [dontShow, setDontShow] = useState(false);
  const today = todayJakarta();

  useEffect(() => {
    let cancelled = false;
    let timer;
    (async () => {
      try {
        // Dua sumber dibaca bersamaan; salah satunya gagal (mis. kolom belum dimigrasi) tidak membatalkan yang lain.
        const [settingsRes, promoRes] = await Promise.all([
          supabase.from('settings').select('key,value').in('key', [POSTER_KEY, POPUP_KEY]),
          supabase.from('promo_posters').select('id,title,description,image_url,start_date,end_date,location,is_active,updated_at').eq('show_as_popup', true).eq('is_active', true),
        ]);
        const rows = settingsRes.error ? [] : settingsRes.data || [];
        const byKey = (k) => rows.find((r) => r.key === k)?.value;
        const device = window.matchMedia('(max-width: 767px)').matches ? 'mobile' : 'desktop';
        const now = todayJakarta();

        // Urutan prioritas: poster iklan lepas > poster dari halaman Promo (yang terbaru diubah) > popup promo voucher.
        const poster = activePoster(byKey(POSTER_KEY));
        const promoPoster = promoRes.error
          ? null
          : [...(promoRes.data || [])]
              .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')))
              .map((raw) => ({ raw, p: normalizePromoPoster(raw) }))
              .find(({ p }) => p.title && isAllowedImage(p.imageUrl) && promoStatus(p.startDate, p.endDate, now) === 'active');
        // Poster lepas yang dipilih dari menu Promo: lokasi dan periode diambil langsung dari poster Promo itu.
        let linked = null;
        if (poster?.promoId) {
          const { data } = await supabase.from('promo_posters').select('id,title,description,image_url,start_date,end_date,location,is_active').eq('id', poster.promoId).eq('is_active', true).maybeSingle();
          if (data) linked = normalizePromoPoster(data);
        }
        const promo = poster || promoPoster ? null : pickActivePopup(normalizePopups(byKey(POPUP_KEY)), now, device);

        let next = null;
        if (poster) {
          if (isAllowedImage(poster.imageUrl)) next = { kind: 'poster', id: `poster:${poster.updatedAt || poster.imageUrl}`, data: linked ? { ...poster, title: '', body: '', period: '', location: linked.location, linkUrl: poster.linkUrl || `/promo/${linked.id}` } : poster }; // dari poster Promo: keterangan di bawah gambar hanya lokasi
        } else if (promoPoster) {
          const { raw, p } = promoPoster;
          next = {
            kind: 'poster',
            id: `promoposter:${p.id}:${raw.updated_at}`,
            data: {
              imageUrl: p.imageUrl,
              title: p.title,
              body: p.description,
              period: p.startDate || p.endDate ? periodLabel(p.startDate, p.endDate) : '',
              location: p.location,
              linkUrl: '/promo',
            },
          };
        } else if (promo) {
          next = { kind: 'promo', id: `promo:${promo.id}:${promo.updatedAt}`, data: promo };
        }
        if (!next || cancelled) return;
        const closed = readClosed();
        if (closed?.id === next.id && closed.until > Date.now()) return;
        setItem(next);
        timer = setTimeout(() => !cancelled && setVisible(true), SHOW_DELAY);
      } catch (err) {
        console.warn('[PromoPopup]', err?.message || err); // galat jaringan: halaman tetap normal tanpa popup
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  // Menutup (X / Esc / klik latar): tanpa centang, popup muncul lagi saat halaman dimuat ulang;
  // dengan centang "Jangan tampilkan lagi", popup ini disembunyikan 12 jam.
  const close = useCallback(() => {
    setVisible(false);
    if (dontShow && item) writeClosed(item.id);
  }, [dontShow, item]);

  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (e) => e.key === 'Escape' && close();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [visible, close]);

  if (!visible || !item) return null;

  return (
    <>
      <ThemedToaster />
      <div
        // Latar gelap buram dengan garis diagonal tipis berwarna kuning (token tema, tanpa heksadesimal baru).
        style={{ backgroundImage: 'repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-yellow-500) 16%, transparent) 0 2px, transparent 2px 16px)' }}
        className={`fixed inset-0 z-100 bg-ink-900/50 backdrop-blur-[4px] flex justify-center overflow-y-auto anim-fade-in ${item.kind === 'promo' ? 'items-end md:items-center md:px-4' : 'items-center px-5 py-8'}`}
        role="dialog"
        aria-modal="true"
        aria-label={item.kind === 'promo' ? item.data.title : 'Pengumuman promosi'}
        onClick={close}
      >
        <div onClick={(e) => e.stopPropagation()} className={item.kind === 'promo' ? 'w-full flex justify-center' : ''}>
          {item.kind === 'poster' ? <PosterView poster={item.data} onClose={close} dontShow={dontShow} onDontShow={setDontShow} /> : <PromoView promo={item.data} today={today} onClose={close} dontShow={dontShow} onDontShow={setDontShow} />}
        </div>
      </div>
    </>
  );
}

export default PromoPopup;
