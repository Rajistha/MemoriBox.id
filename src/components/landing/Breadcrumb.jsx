import React from 'react';
import Link from 'next/link';
import { FiChevronRight } from 'react-icons/fi';
import { siteUrl } from '@/lib/domains';

/**
 * Jejak halaman seperti alamat direktori: Beranda › Paket › Limited.
 * `items`: [{ label, href? }]; item terakhir adalah halaman yang sedang dibuka (tanpa tautan).
 * Sekaligus menerbitkan data terstruktur BreadcrumbList untuk mesin pencari.
 */
export function Breadcrumb({ items = [], className = '' }) {
  if (items.length === 0) return null;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.label,
      ...(it.href ? { item: siteUrl('', it.href === '/' ? '' : it.href) } : {}),
    })),
  };

  return (
    <nav aria-label="Jejak halaman" className={className}>
      <ol className="flex flex-wrap items-center gap-x-1 text-[13px] text-ink-500">
        {items.map((it, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${it.label}-${i}`} className="inline-flex items-center gap-1">
              {i > 0 && <FiChevronRight size={13} className="text-ink-300 shrink-0" aria-hidden="true" />}
              {last || !it.href ? (
                <span aria-current={last ? 'page' : undefined} className={`inline-flex items-center min-h-9 ${last ? 'font-semibold text-ink-900' : ''}`}>
                  {it.label}
                </span>
              ) : (
                <Link href={it.href} className="inline-flex items-center min-h-9 hover:text-ink-900 hover:underline underline-offset-4">
                  {it.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
      {/* Data terstruktur: karakter "<" di-escape agar isi JSON tidak bisa menutup tag script. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
    </nav>
  );
}

export default Breadcrumb;
