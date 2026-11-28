'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { FiArrowUpRight } from 'react-icons/fi';
import SectionHeader from './SectionHeader';
import { GalleryViewer, FilterPills, categoriesOf, labelOf } from './GalleryLightbox';

const STATIC_MAX = 4; // sampai 4 foto: tampil diam di tengah; lebih dari itu: bergeser otomatis ke kiri
const SLIDE_MAX = 12; // batas foto yang ikut bergeser
const INTERVAL = 3500; // jeda antar geseran (ms)

const TILT = ['-rotate-[1.6deg]', 'rotate-[1.2deg]', 'rotate-[0.8deg]', '-rotate-[1deg]'];

function PhotoCard({ item, tilt, onOpen, hidden = false }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      tabIndex={hidden ? -1 : undefined}
      className={`relative block w-full bg-white p-2 pb-8 border border-line shadow-card rounded-xs transition-transform duration-300 spring hover:rotate-0 hover:-translate-y-2 hover:scale-105 hover:z-10 active:scale-100 ${tilt} group`}
      aria-label={`Perbesar foto ${item.title || labelOf(item.category)}`}
    >
      <span aria-hidden="true" className="absolute -top-2.5 left-1/2 -translate-x-1/2 h-5 w-14 bg-yellow-300/80 -rotate-3" />
      <span className="relative block aspect-2/3 overflow-hidden bg-bg">
        <Image
          src={item.url}
          alt={hidden ? '' : item.alt || 'Foto acara MemoriBox'}
          fill
          loading="lazy"
          sizes="(max-width: 768px) 50vw, 25vw"
          className="object-cover"
        />
      </span>
      <span className="absolute inset-x-2 bottom-2 text-xs font-semibold uppercase tracking-[0.18em] text-ink-500 truncate">
        {item.title || labelOf(item.category)}
      </span>
    </button>
  );
}

/**
 * Hasil kerja di beranda: foto bergaya polaroid yang sedikit miring dengan selotip. Sampai 4 foto tampil diam di tengah;
 * lebih dari itu bergeser ke kiri satu kartu demi satu kartu secara otomatis, tanpa tombol (jeda saat di-hover). Tombol menuju galeri lengkap ada di bawah.
 */
export function GalleryCarousel({ gallery = [] }) {
  const [viewing, setViewing] = useState(null);
  const [category, setCategory] = useState('all');

  const categories = useMemo(() => categoriesOf(gallery), [gallery]);
  const items = (category === 'all' ? gallery : gallery.filter((g) => g.category === category)).slice(0, SLIDE_MAX);
  const sliding = items.length > STATIC_MAX;
  const n = items.length;

  // Geser satu kartu tiap INTERVAL; daftar digandakan agar setelah kartu terakhir lompat balik ke awal tanpa terlihat.
  const [idx, setIdx] = useState(0);
  const [snap, setSnap] = useState(false);
  const [step, setStep] = useState(0);
  const trackRef = useRef(null);
  const pausedRef = useRef(false);

  const changeCategory = (c) => {
    setCategory(c);
    setSnap(true);
    setIdx(0);
  };

  useEffect(() => {
    if (!sliding) return undefined;
    const measure = () => {
      const kids = trackRef.current?.children;
      if (kids && kids.length > 1) setStep(kids[1].offsetLeft - kids[0].offsetLeft);
    };
    measure();
    window.addEventListener('resize', measure);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = reduce
      ? null
      : setInterval(() => {
          if (pausedRef.current || document.hidden) return;
          setSnap(false);
          setIdx((i) => i + 1);
        }, INTERVAL);
    return () => {
      window.removeEventListener('resize', measure);
      if (timer) clearInterval(timer);
    };
  }, [sliding, n]);

  const onTrackEnd = (e) => {
    if (e.target !== e.currentTarget) return; // abaikan transisi hover milik kartu di dalamnya
    if (idx >= n) {
      setSnap(true);
      setIdx(0);
    }
  };

  if (gallery.length === 0) return null;

  return (
    <section id="galeri" className="py-14 md:py-20 bg-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <SectionHeader
          eyebrow="Portofolio"
          title="Hasil foto dari acara yang pernah kami tangani."
          desc="Frame dan hasil cetak dirancang mengikuti tema acara klien."
        />

        {categories.length > 1 && (
          <div className="mt-8 flex justify-center">
            <FilterPills categories={categories} value={category} onChange={changeCategory} />
          </div>
        )}

        {sliding ? (
          <div
            className="mt-6 overflow-hidden motion-reduce:overflow-x-auto py-8"
            onMouseEnter={() => { pausedRef.current = true; }}
            onMouseLeave={() => { pausedRef.current = false; }}
            onFocus={() => { pausedRef.current = true; }}
            onBlur={() => { pausedRef.current = false; }}
          >
            <ul
              ref={trackRef}
              onTransitionEnd={onTrackEnd}
              className="flex w-max gap-5 sm:gap-6"
              style={{
                transform: `translateX(-${idx * step}px)`,
                transition: snap ? 'none' : 'transform 700ms cubic-bezier(0.65, 0, 0.35, 1)',
              }}
            >
              {[...items, ...items].map((item, k) => {
                const i = k % n;
                const dup = k >= n;
                return (
                  <li key={`${k}-${item.id}`} className="w-44 sm:w-52 shrink-0" aria-hidden={dup}>
                    <PhotoCard item={item} tilt={TILT[i % 4]} hidden={dup} onOpen={() => setViewing(i)} />
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <ul className="mt-10 flex flex-wrap justify-center gap-5 sm:gap-6">
            {items.map((item, i) => (
              <li key={item.id} className="w-[calc(50%-0.625rem)] sm:w-[calc(50%-0.75rem)] md:w-[calc(25%-1.125rem)]">
                <PhotoCard item={item} tilt={TILT[i % 4]} onOpen={() => setViewing(i)} />
              </li>
            ))}
          </ul>
        )}

        <div className="mt-12 flex justify-center">
          <Link
            href="/galeri"
            className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-sm bg-ink-900 text-white font-bold text-sm hover:bg-ink-700 btn-fx"
          >
            Lihat semua hasil kerja <FiArrowUpRight aria-hidden="true" />
          </Link>
        </div>

        <GalleryViewer items={items} index={viewing} onChange={setViewing} onClose={() => setViewing(null)} />
      </div>
    </section>
  );
}

export default GalleryCarousel;
