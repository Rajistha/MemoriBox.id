'use client';

import React from 'react';
import { FiArrowLeft, FiChevronLeft, FiChevronRight, FiCheck, FiCalendar, FiX } from 'react-icons/fi';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';

/** Kepala halaman: tombol kembali (bila ada), judul, subjudul, dan aksi di kanan. `sticky` = tetap terlihat saat scroll (untuk form). */
export function PageHeader({ title, subtitle, onBack, actions, badge, sticky = false }) {
  const stickyClass = sticky ? 'sticky top-0 z-20 bg-bg -mx-4 sm:-mx-6 md:-mx-8 px-4 sm:px-6 md:px-8 py-3 border-b border-line' : '';
  return (
    <div className={`flex flex-wrap items-center gap-3 ${stickyClass}`}>
      {onBack && (
        <button type="button" onClick={onBack} className="size-10 shrink-0 flex items-center justify-center rounded-lg border border-line bg-white hover:bg-bg text-ink-700 cursor-pointer" aria-label="Kembali">
          <FiArrowLeft size={18} />
        </button>
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-lg sm:text-xl font-heading font-bold text-ink-900 truncate">{title}</h2>
          {badge}
        </div>
        {subtitle && <p className="text-xs sm:text-sm text-ink-500 truncate">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

/** Tombol seragam untuk tab Photobox: kotak kecil, bukan kapsul. */
export function Btn({ className = '', ...props }) {
  return <Button {...props} className={`h-10! rounded-lg! px-4! text-sm! shadow-none! ${className}`} />;
}

/** Kolom isian seragam dengan tombol (tinggi 40px, sudut kecil). */
export function Field({ className = '', ...props }) {
  return <Input {...props} className={`h-10! rounded-lg! text-sm! ${className}`} />;
}

/** Tombol Batal + Simpan di kanan atas form. Harus berada di dalam elemen <form> agar Simpan mengirim formulir. */
export function FormActions({ onCancel, busy, saveLabel = 'Simpan' }) {
  return (
    <>
      <Btn variant="secondary" onClick={onCancel} disabled={busy}>Batal</Btn>
      <Btn type="submit" variant="primary" loading={busy}>{saveLabel}</Btn>
    </>
  );
}

/**
 * Kerangka form di dalam modal (`useModal().open`): judul, pesan galat, isian, lalu Batal + Simpan di kanan bawah.
 * Dipakai untuk form kecil; form besar tetap halaman penuh (PageHeader + Section + FormActions).
 */
export function ModalForm({ title, subtitle, onSubmit, onCancel, busy = false, saveLabel = 'Simpan', error, children }) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <h3 className="font-heading font-bold text-lg text-ink-900">{title}</h3>
        {subtitle && <p className="text-xs text-ink-500 mt-0.5">{subtitle}</p>}
      </div>
      <FormError error={error} />
      {children}
      <div className="flex items-center justify-end gap-2 pt-1">
        <FormActions onCancel={onCancel} busy={busy} saveLabel={saveLabel} />
      </div>
    </form>
  );
}

/** Kelompok isian ber-judul kecil di dalam ModalForm (pengganti Section yang berkartu). */
export function FormGroup({ title, description, children }) {
  return (
    <div className="space-y-2">
      {title && <h4 className="text-sm font-bold text-ink-900">{title}</h4>}
      {description && <p className="text-xs text-ink-500 -mt-1">{description}</p>}
      {children}
    </div>
  );
}

/** Pesan galat formulir, tampil tepat di bawah kepala halaman. */
export function FormError({ error }) {
  if (!error) return null;
  return (
    <p className="text-sm text-danger font-medium bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">
      {error}
    </p>
  );
}

/** Kartu bagian halaman/formulir dengan judul. Gaya netral: putih, garis tipis, tanpa bayangan berat. */
export function Section({ title, description, action, children, className = '', flush = false }) {
  return (
    <section className={`bg-white border border-line rounded-xl min-w-0 ${className}`}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-line">
          <div className="min-w-0">
            <h3 className="text-sm font-heading font-bold text-ink-900">{title}</h3>
            {description && <p className="text-xs text-ink-500 mt-0.5">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={flush ? '' : 'p-4 sm:p-5'}>{children}</div>
    </section>
  );
}

/** Tabel data untuk layar lebar; di layar sempit tiap baris tampil sebagai kartu lewat `renderCard`. */
export function DataTable({ columns, rows, rowKey, onRowClick, renderCard, rowActions, maxHeight }) {
  return (
    <>
      <div
        className={`hidden md:block bg-white border border-line rounded-xl ${maxHeight ? 'overflow-auto' : 'overflow-hidden'}`}
        style={maxHeight ? { maxHeight } : undefined}
      >
        <table className="w-full text-sm">
          <thead className={`bg-bg text-left ${maxHeight ? 'sticky top-0 z-10' : ''}`}>
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col" className={`px-4 py-2.5 text-xs font-bold text-ink-500 uppercase tracking-wide ${c.className || ''}`}>{c.header}</th>
              ))}
              {rowActions && <th scope="col" className="px-4 py-2.5 w-px"><span className="sr-only">Aksi</span></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={rowKey(row)} onClick={onRowClick ? () => onRowClick(row) : undefined} className={onRowClick ? 'hover:bg-yellow-50/40 cursor-pointer' : ''}>
                {columns.map((c) => (
                  <td key={c.key} className={`px-4 py-3 text-ink-900 ${c.className || ''}`}>{c.render(row)}</td>
                ))}
                {rowActions && (
                  <td className="px-4 py-2 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1">{rowActions(row)}</div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className={`md:hidden space-y-2 ${maxHeight ? 'overflow-y-auto' : ''}`} style={maxHeight ? { maxHeight } : undefined}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="bg-white border border-line rounded-xl">
            {renderCard(row)}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Tombol ikon kecil untuk aksi baris tabel. */
export function IconButton({ icon: Icon, label, onClick, tone = 'default', disabled = false }) {
  const toneClass = tone === 'danger' ? 'text-red-600 hover:bg-red-50' : 'text-ink-700 hover:bg-bg';
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`size-10 shrink-0 flex items-center justify-center rounded-lg cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${toneClass}`} aria-label={label} title={label}>
      <Icon size={16} />
    </button>
  );
}

export function Pager({ page, totalPages, totalElements, label, onPage }) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-ink-500">{totalElements} {label}</span>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => onPage(Math.max(0, page - 1))} disabled={page === 0} className="size-10 flex items-center justify-center rounded-lg border border-line bg-white hover:bg-bg disabled:opacity-40 cursor-pointer" aria-label="Halaman sebelumnya">
          <FiChevronLeft />
        </button>
        <span className="text-xs font-bold text-ink-700">{page + 1} / {totalPages}</span>
        <button type="button" onClick={() => onPage(Math.min(totalPages - 1, page + 1))} disabled={page + 1 >= totalPages} className="size-10 flex items-center justify-center rounded-lg border border-line bg-white hover:bg-bg disabled:opacity-40 cursor-pointer" aria-label="Halaman berikutnya">
          <FiChevronRight />
        </button>
      </div>
    </div>
  );
}

export function EmptyBlock({ icon: Icon, title, text, action }) {
  return (
    <div className="bg-white border border-dashed border-line rounded-xl p-10 text-center">
      <div className="size-12 rounded-xl bg-bg text-ink-500 flex items-center justify-center mx-auto mb-3">
        <Icon size={22} aria-hidden="true" />
      </div>
      <p className="text-sm font-bold text-ink-900">{title}</p>
      {text && <p className="text-xs text-ink-500 mt-1 max-w-xs mx-auto">{text}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

// Gambar dari penyimpanan backend (URL publik). Memakai <img> biasa karena host gambar tidak tetap.
export function RemoteImage({ src, alt, className = '' }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" className={`bg-bg object-contain ${className}`} />;
}

/** Kartu angka ringkas. */
export function StatTile({ icon: Icon, label, value, hint }) {
  return (
    <div className="bg-white border border-line rounded-xl p-4 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-ink-500 tracking-wide truncate">{label}</span>
        {Icon && <Icon size={16} className="text-ink-300 shrink-0" aria-hidden="true" />}
      </div>
      <p className="mt-2 text-xl sm:text-2xl font-heading font-bold text-ink-900 truncate">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-500 truncate">{hint}</p>}
    </div>
  );
}

const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const WEEKDAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const pad = (n) => String(n).padStart(2, '0');
const ymdOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parseYmd = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
  return m ? { y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3]) } : null;
};
const todayParts = () => {
  const n = new Date();
  return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() };
};

/**
 * Pemilih tanggal berupa popover di bawah kolom (bukan modal). value/onChange berformat 'YYYY-MM-DD'.
 * min/max membatasi tanggal yang bisa dipilih; `clearable` menampilkan tombol Hapus.
 */
export function DateInput({ label, value, onChange, min, max, helper, clearable = false, placeholder = 'Pilih tanggal', inline = false }) {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef(null);
  const selected = parseYmd(value);
  const today = todayParts();
  const [view, setView] = React.useState(() => selected || today); // bulan yang sedang ditampilkan

  React.useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    if (!open) setView(selected || today);
    setOpen((o) => !o);
  };

  const shiftMonth = (delta) => {
    const d = new Date(view.y, view.m + delta, 1);
    setView({ y: d.getFullYear(), m: d.getMonth(), d: 1 });
  };

  const disabled = (ymd) => (min && ymd < min) || (max && ymd > max);
  const pick = (ymd) => {
    if (disabled(ymd)) return;
    onChange(ymd);
    setOpen(false);
  };

  // Senin sebagai hari pertama; sel kosong sebelum tanggal 1.
  const firstWeekday = (new Date(view.y, view.m, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  const todayYmdStr = ymdOf(today.y, today.m, today.d);
  const label2 = selected ? `${selected.d} ${MONTHS_ID[selected.m]} ${selected.y}` : '';

  return (
    <div className="flex flex-col gap-1.5 w-full" ref={rootRef}>
      {label && <span className="text-xs font-bold text-ink-700 tracking-wide">{label}</span>}
      <div className="relative">
        <button
          type="button"
          onClick={toggle}
          aria-haspopup="dialog"
          aria-expanded={open}
          className="w-full h-10 pl-10 pr-9 rounded-lg border border-line bg-surface text-sm text-left text-ink-900 hover:border-yellow-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-500 cursor-pointer"
        >
          <span className={label2 ? 'font-medium' : 'text-ink-300'}>{label2 || placeholder}</span>
        </button>
        <FiCalendar className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-500 pointer-events-none" size={16} aria-hidden="true" />
        {clearable && value && (
          <button type="button" onClick={() => onChange('')} className="absolute right-1 top-1/2 -translate-y-1/2 size-8 flex items-center justify-center rounded-md text-ink-500 hover:bg-bg cursor-pointer" aria-label="Hapus tanggal">
            <FiX size={14} />
          </button>
        )}

        {open && (
          <div
            role="dialog"
            aria-label="Pilih tanggal"
            className={`mt-2 bg-white border border-line rounded-xl p-3 ${
              inline ? 'w-full' : 'absolute left-0 top-full z-50 w-72 max-w-[calc(100vw-2rem)] shadow-float'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <button type="button" onClick={() => shiftMonth(-1)} className="size-9 flex items-center justify-center rounded-lg text-ink-700 hover:bg-bg cursor-pointer" aria-label="Bulan sebelumnya">
                <FiChevronLeft />
              </button>
              <span className="text-sm font-heading font-bold text-ink-900">{MONTHS_ID[view.m]} {view.y}</span>
              <button type="button" onClick={() => shiftMonth(1)} className="size-9 flex items-center justify-center rounded-lg text-ink-700 hover:bg-bg cursor-pointer" aria-label="Bulan berikutnya">
                <FiChevronRight />
              </button>
            </div>

            <div className="grid grid-cols-7 text-center mb-1">
              {WEEKDAYS_ID.map((w, i) => (
                <span key={w} className={`text-[11px] font-bold py-1 ${i === 6 ? 'text-red-500' : 'text-ink-500'}`}>{w}</span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-y-0.5">
              {cells.map((day, i) => {
                if (day === null) return <span key={`e${i}`} />;
                const ymd = ymdOf(view.y, view.m, day);
                const isSelected = value && value.slice(0, 10) === ymd;
                const isToday = ymd === todayYmdStr;
                const off = disabled(ymd);
                return (
                  <button
                    key={ymd}
                    type="button"
                    onClick={() => pick(ymd)}
                    disabled={off}
                    aria-pressed={isSelected}
                    className={`mx-auto size-9 rounded-lg text-sm transition ${
                      isSelected
                        ? 'bg-yellow-500 text-ink-900 font-bold'
                        : off
                          ? 'text-ink-300 cursor-not-allowed'
                          : `hover:bg-yellow-50 text-ink-900 cursor-pointer ${isToday ? 'font-bold ring-1 ring-yellow-500' : ''}`
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between mt-2 pt-2 border-t border-line">
              <button type="button" onClick={() => pick(todayYmdStr)} disabled={disabled(todayYmdStr)} className="min-h-9 px-2 text-xs font-bold text-yellow-800 hover:bg-yellow-50 rounded-md disabled:opacity-40 cursor-pointer">
                Hari ini
              </button>
              <button type="button" onClick={() => setOpen(false)} className="min-h-9 px-2 text-xs font-bold text-ink-500 hover:bg-bg rounded-md cursor-pointer">
                Tutup
              </button>
            </div>
          </div>
        )}
      </div>
      {helper && <span className="text-xs text-ink-500">{helper}</span>}
    </div>
  );
}

/** Baris "label: nilai" untuk halaman detail. */
export function InfoRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-line last:border-0">
      <dt className="text-xs font-bold text-ink-500 shrink-0">{label}</dt>
      <dd className="text-sm text-ink-900 text-right min-w-0 break-words">{children}</dd>
    </div>
  );
}

/** Pilih satu atau beberapa item bergambar dengan kotak yang bisa diketuk. `single` = pilih satu (nilai = id). */
export function ImageTileSelect({ items, value, onChange, imageOf, single = false, emptyText, aspect = 'aspect-square' }) {
  if (items.length === 0) return <p className="text-xs text-ink-500">{emptyText}</p>;
  const selectedIds = single ? (value ? [value] : []) : value;
  const toggle = (id) => {
    if (single) return onChange(id);
    return onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  };
  return (
    <div className="flex flex-col gap-3">
      {!single && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-ink-500">{selectedIds.length} dari {items.length} dipilih</span>
          <button type="button" onClick={() => onChange(selectedIds.length === items.length ? [] : items.map((i) => i.id))} className="min-h-10 px-3 text-xs font-bold text-yellow-800 hover:bg-yellow-50 rounded-lg cursor-pointer">
            {selectedIds.length === items.length ? 'Kosongkan semua' : 'Pilih semua'}
          </button>
        </div>
      )}
      <ul className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
        {items.map((item) => {
          const on = selectedIds.includes(item.id);
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => toggle(item.id)}
                aria-pressed={on}
                className={`relative w-full rounded-lg border-2 p-1.5 text-left transition cursor-pointer ${on ? 'border-yellow-500 bg-yellow-50' : 'border-line bg-white hover:border-yellow-300'}`}
              >
                <RemoteImage src={imageOf(item)} alt="" className={`w-full ${aspect} rounded-md`} />
                <span className="block mt-1 text-[11px] font-bold text-ink-900 truncate">{item.name}</span>
                {on && (
                  <span className="absolute top-2 right-2 size-5 rounded-full bg-yellow-500 text-ink-900 flex items-center justify-center shadow-xs">
                    <FiCheck size={12} />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
