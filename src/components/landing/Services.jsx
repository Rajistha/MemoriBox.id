import React from 'react';
import SectionHeader from './SectionHeader';
import Reveal from './Reveal';

/** Kartu layanan: nomor berbentuk stiker miring; isi (judul, deskripsi) diatur dari menu Profil di admin. */
export function Services({ services = [] }) {
  if (services.length === 0) return null;

  return (
    <section id="layanan" className="py-14 md:py-20 bg-white cv-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <SectionHeader eyebrow="Layanan" title="Satu tim untuk semua kebutuhan photobooth acara Anda." className="mb-10" />

        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {services.map((item, i) => (
            <Reveal as="li" key={`${item.title}-${i}`} delay={(i % 3) * 70} className="flex">
              <div
                className={`w-full rounded-sm border border-line p-7 text-center transition-transform duration-300 hover:-rotate-1 ${
                  i % 2 === 0 ? 'bg-surface' : 'bg-yellow-50'
                }`}
              >
                <span
                  className={`inline-flex size-11 items-center justify-center rounded-xs bg-yellow-500 text-ink-900 font-heading font-bold tabular-nums ${
                    i % 2 === 0 ? '-rotate-6' : 'rotate-6'
                  }`}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-5 font-heading font-bold text-lg text-ink-900 leading-snug">{item.title}</h3>
                {item.desc && <p className="mt-2 text-sm text-ink-700 leading-relaxed">{item.desc}</p>}
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default Services;
