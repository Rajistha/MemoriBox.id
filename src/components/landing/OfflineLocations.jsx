import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { FiArrowRight, FiMapPin } from 'react-icons/fi';
import { locationPath, mapsLink, statusLabel } from '@/lib/offlineLocations';
import SectionHeader from './SectionHeader';
import Reveal from './Reveal';

const BADGE = {
  open: 'bg-green-50 text-success border-green-200',
  soon: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  closed: 'bg-red-50 text-danger border-red-200',
};

function LocationCard({ loc, wide }) {
  return (
    <article className={`group relative h-full border border-line bg-surface rounded-sm overflow-hidden card-fx ${wide ? 'grid md:grid-cols-2' : 'flex flex-col'}`}>
      <div className={`relative bg-yellow-50 ${wide ? 'aspect-4/3 md:aspect-auto md:min-h-72' : 'aspect-4/3'}`}>
        {loc.image_url && (
          <Image src={loc.image_url} alt={loc.title} fill sizes={wide ? '(max-width: 768px) 100vw, 576px' : '(max-width: 640px) 100vw, 448px'} className="object-cover transition-transform duration-500 group-hover:scale-105" />
        )}
      </div>
      <div className={`flex flex-col ${wide ? 'p-6 sm:p-9 justify-center' : 'p-6 flex-1'}`}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-ink-700 truncate">{loc.partner}</span>
          <span className={`px-2 py-1 rounded-xs border text-xs font-bold uppercase tracking-[0.12em] shrink-0 ${BADGE[loc.status] || BADGE.open}`}>
            {statusLabel(loc.status)}
          </span>
        </div>
        <h3 className={`mt-3 font-heading font-bold tracking-tight text-ink-900 ${wide ? 'text-3xl' : 'text-xl'}`}><Link href={locationPath(loc)} className="after:absolute after:inset-0 after:content-['']">
            {loc.title}
          </Link>
        </h3>
        {loc.city && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-500">
            <FiMapPin className="shrink-0" /> {loc.city}
          </p>
        )}
        <div className="mt-auto pt-6">
          <a
            href={mapsLink(loc)}
            target="_blank"
            rel="noreferrer"
            className="relative z-10 flex items-center justify-center gap-2 h-12 px-6 rounded-sm bg-yellow-500 text-ink-900 font-bold text-sm hover:bg-yellow-400 active:bg-yellow-600 btn-fx"
          >
            Petunjuk Arah <FiArrowRight className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
}

/** "Temukan Memoribox Offline": lokasi photobooth tetap, diatur dari panel admin (menu Lokasi Offline). */
export function OfflineLocations({ locations = [] }) {
  if (locations.length === 0) return null;
  const single = locations.length === 1;

  return (
    <section id="lokasi" className="py-14 md:py-20 bg-bg border-y border-line">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <SectionHeader eyebrow="Lokasi tetap" title="Temukan Memoribox Offline" />

        <ul className={`mt-8 grid gap-5 ${single ? 'max-w-md mx-auto' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
          {locations.map((loc, i) => (
            <Reveal as="li" key={loc.id} delay={i * 100}>
              <LocationCard loc={loc} />
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default OfflineLocations;
