import React from 'react';
import Reveal from './Reveal';

/** Judul seksi di tengah: label berbentuk stiker miring, judul tebal, keterangan singkat. */
export function SectionHeader({ eyebrow, title, desc, className = '' }) {
  return (
    <Reveal className={`max-w-2xl mx-auto text-center ${className}`}>
      {eyebrow && (
        <span className="inline-block -rotate-2 bg-yellow-500 text-ink-900 text-xs font-bold uppercase tracking-[0.14em] px-3 py-1.5 rounded-xs mb-4">
          {eyebrow}
        </span>
      )}
      <h2 className="font-heading font-bold text-3xl sm:text-[40px] tracking-tight leading-[1.1] text-ink-900 text-balance">{title}</h2>
      {desc && <p className="mt-4 leading-relaxed text-ink-700 text-balance">{desc}</p>}
    </Reveal>
  );
}

export default SectionHeader;
