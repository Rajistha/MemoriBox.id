import React from 'react';
import { FiPlus } from 'react-icons/fi';
import SectionHeader from './SectionHeader';
import Reveal from './Reveal';

export function FaqSection({ faqs = [] }) {
  if (faqs.length === 0) return null;

  return (
    <section id="faq" className="py-14 md:py-20 bg-white cv-auto">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <SectionHeader eyebrow="FAQ" title="Pertanyaan yang sering diajukan." className="mb-10" />
        <Reveal className="space-y-3">
          {faqs.map((f) => (
            <details key={f.q} className="group rounded-sm border border-line bg-surface open:bg-yellow-50 open:border-yellow-500 transition-colors">
              <summary className="list-none cursor-pointer min-h-14 px-5 py-3 flex items-center justify-between gap-4 font-heading font-semibold text-ink-900">
                {f.q}
                <FiPlus className="shrink-0 text-ink-900 transition-transform duration-200 group-open:rotate-45" aria-hidden="true" />
              </summary>
              <p className="px-5 pb-5 text-sm text-ink-700 leading-relaxed">{f.a}</p>
            </details>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

export default FaqSection;
