'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { FiArrowUpRight } from 'react-icons/fi';
import SectionHeader from './SectionHeader';
import { GalleryViewer } from './GalleryLightbox';

/** Portofolio flyer: grid poster yang bisa diperbesar. Tidak tampil bila belum ada flyer. */
export function FlyerShowcase({ flyers = [] }) {
  const [viewing, setViewing] = useState(null);
  if (flyers.length === 0) return null;

  return (
    <section id="flyer" className="py-14 md:py-20 bg-bg">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <SectionHeader
          eyebrow="Flyer"
          title="Desain flyer yang pernah kami buat."
          desc="Materi promosi dan undangan acara klien, dirancang selaras dengan tema dan hasil cetaknya."
        />

        <ul className="mt-10 grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
          {flyers.map((item, i) => (
            <li key={item.id} className="min-w-0">
              <button
                type="button"
                onClick={() => setViewing(i)}
                className="group relative block w-full aspect-4/5 overflow-hidden rounded-xs border border-line bg-white shadow-card transition-transform duration-300 hover:-translate-y-1"
                aria-label={`Perbesar flyer ${item.title || ''}`.trim()}
              >
                <Image
                  src={item.url}
                  alt={item.alt || item.title || 'Flyer MemoriBox'}
                  fill
                  loading="lazy"
                  sizes="(max-width: 768px) 50vw, 25vw"
                  className="object-cover"
                />
              </button>
              {item.note && <p className="mt-2 text-center text-xs font-semibold text-ink-700 truncate" title={item.note}>{item.note}</p>}
            </li>
          ))}
        </ul>

        <div className="mt-10 flex justify-center">
          <Link href="/promo" className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-sm bg-ink-900 text-white font-bold text-sm hover:bg-ink-700 btn-fx">
            Lihat promo yang sedang berlangsung <FiArrowUpRight aria-hidden="true" />
          </Link>
        </div>

        <GalleryViewer items={flyers} index={viewing} onChange={setViewing} onClose={() => setViewing(null)} />
      </div>
    </section>
  );
}

export default FlyerShowcase;
