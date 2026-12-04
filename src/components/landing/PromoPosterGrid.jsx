import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { FiCalendar, FiMapPin } from 'react-icons/fi';
import { PROMO_STATUS_LABEL } from '@/lib/promoPosters';

const TILT = ['-rotate-[1.4deg]', 'rotate-[1deg]', 'rotate-[0.6deg]', '-rotate-[0.8deg]'];
const BADGE = {
  active: 'bg-yellow-500 text-ink-900',
  soon: 'bg-white text-ink-900 border border-ink-300',
};

/** Halaman /promo: poster bergaya kertas ditempel; tiap poster membuka halaman sendiri (/promo/[id]). */
export function PromoPosterGrid({ promos = [] }) {
  if (promos.length === 0) {
    return (
      <p className="rounded-sm border border-dashed border-ink-300 bg-surface px-5 py-10 text-center text-sm text-ink-700">
        Belum ada promo yang berlangsung saat ini. Cek lagi nanti ya.
      </p>
    );
  }

  return (
    <div>
      <ul className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 gap-8 sm:gap-10">
        {promos.map((p, i) => (
          <li key={p.id} className="min-w-0">
            <article className={`relative bg-white p-3 pb-4 border border-line shadow-card rounded-xs ${TILT[i % 4]}`}>
              <span aria-hidden="true" className="absolute -top-3 left-1/2 -translate-x-1/2 h-6 w-20 bg-yellow-300/80 rotate-2 z-10" />
              <Link
                href={`/promo/${p.id}`}
                className="relative block w-full aspect-4/5 overflow-hidden bg-bg"
                aria-label={`Lihat promo ${p.title}`}
              >
                <Image src={p.imageUrl} alt={p.title} fill loading="lazy" sizes="(max-width: 480px) 90vw, (max-width: 1024px) 45vw, 30vw" className="object-contain" />
              </Link>

              <div className="mt-3 text-left">
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${BADGE[p.status] || BADGE.active}`}>{PROMO_STATUS_LABEL[p.status]}</span>
                <h2 className="mt-2 font-heading font-bold text-lg text-ink-900 wrap-break-word"><Link href={`/promo/${p.id}`} className="hover:underline">{p.title}</Link></h2>
                {p.description && <p className="mt-1 text-sm leading-relaxed text-ink-700 wrap-break-word">{p.description}</p>}
                <dl className="mt-3 space-y-1.5 text-sm text-ink-700">
                  <div className="flex items-start gap-2">
                    <dt className="sr-only">Periode</dt>
                    <FiCalendar className="mt-0.5 shrink-0 text-yellow-800" aria-hidden="true" />
                    <dd className="min-w-0">{p.period}</dd>
                  </div>
                  {p.location && (
                    <div className="flex items-start gap-2">
                      <dt className="sr-only">Lokasi</dt>
                      <FiMapPin className="mt-0.5 shrink-0 text-yellow-800" aria-hidden="true" />
                      <dd className="min-w-0 wrap-break-word">{p.location}</dd>
                    </div>
                  )}
                </dl>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default PromoPosterGrid;
