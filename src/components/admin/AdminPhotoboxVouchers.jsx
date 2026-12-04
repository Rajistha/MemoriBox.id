'use client';

import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { FiSearch, FiPlus, FiTag, FiCopy, FiDownload, FiImage, FiFileText, FiEdit2, FiTrash2, FiEye } from 'react-icons/fi';
import { formatRupiah, formatDate, todayYmd } from '@/lib/utils';
import { photoboxApi, flag, PROMO_TYPES } from '@/lib/photobox';
import { formatThousand } from '@/lib/invoiceUtils';
import { POPUP_AUDIENCE, DEFAULT_PROMO_BODY, upsertVoucherPopup, removeVoucherPopup } from '@/lib/landingPopups';
import { readPopupItems, writePopupItems } from '@/lib/popupStore';
import { useModal } from '@/components/ui/ModalProvider';
import Badge from '@/components/ui/Badge';
import CustomListbox from '@/components/ui/CustomListbox';
import ErrorState from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { PageHeader, Section, DataTable, IconButton, Pager, EmptyBlock, DateInput, StatTile, Btn as Button, Field as Input, FormActions, FormError } from '@/components/admin/PhotoboxUi';

const PAGE_SIZE = 10;
const MAX_TOTAL = 500; // batas wajar jumlah kode per kampanye agar pembuatan tidak membebani server
const PERCENT = 'POTONGAN_PERSENTASE';
const NOMINAL = 'POTONGAN_NOMINAL';

const valueText = (promo) => (promo.type === PERCENT ? `${Number(promo.value)}%` : formatRupiah(promo.value));
const expiryText = (promo) => {
  const useExpiry = flag(promo, 'isUseExpiredDate', 'useExpiredDate');
  return useExpiry && promo.expiredDate ? formatDate(String(promo.expiredDate).slice(0, 10), { shortMonth: true }) : 'Tanpa batas';
};

const copyText = async (text, okMessage) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(okMessage);
  } catch {
    toast.error('Gagal menyalin. Salin manual dari daftar.');
  }
};

/** Daftar kode milik satu kampanye voucher, dengan status terpakai/tersedia dan tombol salin. */
function CodesView({ promo, onBack }) {
  const [codes, setCodes] = useState(null);
  const [error, setError] = useState('');
  const [copying, setCopying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [designing, setDesigning] = useState(false);
  const [dummying, setDummying] = useState(false);

  // Mengambil semua kode dengan menelusuri semua halaman (maks 1.000 kode).
  const fetchAllCodes = useCallback(async () => {
    const all = [];
    for (let p = 0; p < 10; p += 1) {
      const res = await photoboxApi('promo-code-details', { query: { promoCodeId: promo.id, page: p, size: 100 } });
      all.push(...(res?.content || []));
      if (p + 1 >= (res?.page?.totalPages ?? 1)) break;
    }
    return all;
  }, [promo.id]);

  const load = useCallback(() => {
    setError('');
    setCodes(null);
    fetchAllCodes()
      .then(setCodes)
      .catch((err) => setError(err?.message || 'Gagal memuat kode.'));
  }, [fetchAllCodes]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Menyalin semua kode ke clipboard.
  const copyAll = async () => {
    setCopying(true);
    try {
      const codes = (await fetchAllCodes()).map((c) => c.code);
      await copyText(codes.join('\n'), `${codes.length} kode tersalin`);
    } catch (err) {
      toast.error(err?.message || 'Gagal memuat kode.');
    } finally {
      setCopying(false);
    }
  };

  const saveBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000); // ditunda agar unduhan sempat dimulai di semua peramban
  };

  // PDF cetak: semua kode yang masih tersedia, 7 x 4 cm horizontal, 20 kartu per lembar A4 lanskap.
  const downloadDesign = async () => {
    setDesigning(true);
    try {
      const codes = (await fetchAllCodes()).filter((c) => !c.usedAt).map((c) => c.code);
      if (codes.length === 0) {
        toast.error('Tidak ada kode tersedia untuk dicetak.');
        return;
      }
      const { buildVoucherPdf } = await import('@/lib/voucherPdf');
      const blob = await buildVoucherPdf(promo, codes, expiryText(promo));
      saveBlob(blob, `desain-voucher-${promo.prefix || 'kode'}-${todayYmd()}.pdf`);
      toast.success(`Desain ${codes.length} voucher diunduh`);
    } catch (err) {
      toast.error(err?.message || 'Gagal membuat desain voucher.');
    } finally {
      setDesigning(false);
    }
  };

  // JPEG dummy untuk customer: satu voucher, kode berisi "<PREFIX> x MemoriBox.id", tanpa kode asli.
  const downloadDummy = async () => {
    setDummying(true);
    try {
      const { buildVoucherJpeg } = await import('@/lib/voucherImage');
      const blob = await buildVoucherJpeg(promo, `${promo.prefix || 'KODE'} x MemoriBox.id`, expiryText(promo));
      saveBlob(blob, `dummy-voucher-${promo.prefix || 'kode'}-${todayYmd()}.jpg`);
      toast.success('JPEG dummy diunduh');
    } catch (err) {
      toast.error(err?.message || 'Gagal membuat JPEG dummy.');
    } finally {
      setDummying(false);
    }
  };

  // Mengunduh semua kode sebagai berkas Excel (.xlsx), dibuat di client.
  const downloadExcel = async () => {
    setExporting(true);
    try {
      const codes = await fetchAllCodes();
      const { default: ExcelJS } = await import('exceljs');
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Voucher');
      ws.addRow(['Nama voucher', promo.name]);
      ws.addRow(['Potongan', `${valueText(promo)} (${PROMO_TYPES[promo.type] || promo.type})`]);
      ws.addRow(['Berlaku sampai', expiryText(promo)]);
      ws.addRow([]);
      const header = ws.addRow(['No', 'Kode', 'Status', 'Waktu terpakai']);
      header.font = { bold: true };
      codes.forEach((c, i) => ws.addRow([i + 1, c.code, c.usedAt ? 'Terpakai' : 'Tersedia', c.usedAt || '']));
      ws.getColumn(1).width = 16;
      ws.getColumn(2).width = 24;
      ws.getColumn(3).width = 14;
      ws.getColumn(4).width = 24;
      ws.getColumn(1).alignment = { horizontal: 'left' };
      const buffer = await wb.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `voucher-${promo.prefix || 'kode'}-${todayYmd()}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); // ditunda agar unduhan sempat dimulai di semua peramban
      toast.success(`${codes.length} kode diunduh`);
    } catch (err) {
      toast.error(err?.message || 'Gagal membuat Excel.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader title={promo.name} subtitle={`${promo.prefix} · ${valueText(promo)} · ${expiryText(promo)}`} onBack={onBack} />

      {codes && codes.length > 0 && (() => {
        const used = codes.filter((c) => c.usedAt).length;
        const pct = Math.round((used / codes.length) * 100);
        return (
          <div className="grid grid-cols-3 gap-3">
            <StatTile label="Total kode" value={codes.length} />
            <StatTile label="Terpakai" value={used} hint={`${pct}% dari total`} />
            <StatTile label="Tersedia" value={codes.length - used} />
          </div>
        );
      })()}

      <Section title="Ekspor kode">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Button size="sm" variant="secondary" icon={FiCopy} loading={copying} onClick={copyAll} className="w-full h-11!">Salin semua</Button>
          <Button size="sm" variant="secondary" icon={FiDownload} loading={exporting} onClick={downloadExcel} className="w-full h-11!">Excel</Button>
          <Button size="sm" variant="secondary" icon={FiImage} loading={designing} onClick={downloadDesign} className="w-full h-11!" title="Unduh PDF voucher 7 x 4 cm berisi kode asli untuk dicetak">PDF Cetak</Button>
          <Button size="sm" variant="secondary" icon={FiFileText} loading={dummying} onClick={downloadDummy} className="w-full h-11!" title="Unduh JPEG satu voucher contoh (kode: PREFIX x MemoriBox.id) untuk dikirim ke customer">JPEG Dummy</Button>
        </div>
      </Section>

      <Section title={`Daftar kode (${codes ? codes.length : promo.total})`} flush>
        {error ? (
          <div className="p-4"><ErrorState title="Gagal memuat" message={error} onRetry={load} /></div>
        ) : !codes ? (
          <div className="p-4 space-y-2" aria-busy="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-9" />
            ))}
          </div>
        ) : (
          <ul className="max-h-[28rem] overflow-y-auto divide-y divide-line">
            {codes.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-1.5">
                <button
                  type="button"
                  onClick={() => copyText(c.code, 'Kode tersalin')}
                  className="flex-1 min-w-0 text-left font-mono text-sm font-bold text-ink-900 truncate cursor-pointer min-h-9"
                  title="Klik untuk menyalin"
                >
                  {c.code}
                </button>
                {c.usedAt ? <Badge variant="neutral" size="sm">Terpakai · {c.usedAt}</Badge> : <Badge variant="success" size="sm">Tersedia</Badge>}
                <div className="relative shrink-0 group/copy">
                  <button
                    type="button"
                    onClick={() => copyText(c.code, 'Kode tersalin')}
                    aria-label={`Salin kode ${c.code}`}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-md text-ink-700 hover:bg-yellow-100 hover:text-ink-900 focus-visible:bg-yellow-100 cursor-pointer transition-colors"
                  >
                    <FiCopy className="w-4 h-4" aria-hidden="true" />
                  </button>
                  {/* Tooltip kustom: muncul di kiri tombol saat hover/fokus, tidak terpotong daftar yang bisa di-scroll */}
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute right-full top-1/2 mr-2 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-md bg-ink-900 px-2.5 py-1 text-xs font-semibold text-surface shadow-float opacity-0 transition duration-150 group-hover/copy:translate-x-0 group-hover/copy:opacity-100 group-focus-within/copy:translate-x-0 group-focus-within/copy:opacity-100 z-10"
                  >
                    Salin kode
                    <span aria-hidden="true" className="absolute left-full top-1/2 -translate-y-1/2 border-4 border-transparent border-l-ink-900" />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

/** Form voucher (halaman penuh). Tambah: backend membuat `total` kode berformat PREFIX-XXXXXX. Ubah: hanya nama dan masa berlaku. */
function VoucherForm({ promo, onDone, onCancel }) {
  const isEdit = Boolean(promo);
  const hadExpiry = isEdit && flag(promo, 'isUseExpiredDate', 'useExpiredDate') && Boolean(promo.expiredDate);
  const [name, setName] = useState(promo?.name || '');
  const [type, setType] = useState(promo?.type || PERCENT);
  const [value, setValue] = useState(isEdit ? String(Number(promo.value)) : '');
  const [total, setTotal] = useState(isEdit ? String(promo.total) : '');
  const [prefix, setPrefix] = useState(promo?.prefix || '');
  const [useExpiry, setUseExpiry] = useState(hadExpiry);
  const [expiry, setExpiry] = useState(hadExpiry ? String(promo.expiredDate).slice(0, 10) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Popup promo di landing (disimpan di Supabase, dikaitkan ke id voucher).
  const [popup, setPopup] = useState({ on: false, title: '', body: '', buttonText: '', audience: 'all', code: '' });
  const [popupLoading, setPopupLoading] = useState(isEdit);
  const [popupExisting, setPopupExisting] = useState(false);
  const setPop = (patch) => setPopup((p) => ({ ...p, ...patch }));

  useEffect(() => {
    if (!isEdit) return undefined;
    let cancelled = false;
    readPopupItems()
      .then((items) => {
        const found = items.find((p) => p.voucherId === String(promo.id));
        if (cancelled || !found) return;
        setPopupExisting(true);
        setPopup({ on: found.enabled, title: found.title, body: found.body, buttonText: found.buttonText, audience: found.audience, code: found.code });
      })
      .catch(() => toast.error('Pengaturan popup gagal dimuat. Mengubahnya akan menimpa pengaturan lama.'))
      .finally(() => !cancelled && setPopupLoading(false));
    return () => {
      cancelled = true;
    };
  }, [isEdit, promo]);

  // Menyimpan pengaturan popup setelah voucher berhasil disimpan; gagalnya popup tidak membatalkan voucher.
  const syncPopup = async (voucherId, v) => {
    if (!popup.on && !popupExisting) return;
    try {
      const items = await readPopupItems();
      const numValue = Number(v.value);
      const entry = {
        id: `voucher_${voucherId}`,
        voucherId: String(voucherId),
        enabled: popup.on,
        startDate: '',
        endDate: v.expiry || '',
        audience: popup.audience,
        title: popup.title.trim() || v.name,
        body: popup.body.trim(),
        discountText: v.type === PERCENT ? `Diskon ${numValue}%` : `Potongan ${formatRupiah(numValue)}`,
        code: popup.code.trim().toUpperCase() || v.prefix,
        buttonText: popup.buttonText.trim(),
        updatedAt: new Date().toISOString(),
      };
      await writePopupItems(upsertVoucherPopup(items, entry));
    } catch (err) {
      toast.error(`Voucher tersimpan, tetapi popup gagal disimpan: ${err?.message || 'galat'}`);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return setError('Nama voucher wajib diisi.');
    if (useExpiry && !expiry) return setError('Pilih tanggal berakhir atau matikan batas waktu.');
    if (useExpiry && !isEdit && expiry < todayYmd()) return setError('Tanggal berakhir tidak boleh di masa lalu.');
    const expiredDate = useExpiry ? `${expiry}T00:00:00Z` : null;

    if (isEdit) {
      setError('');
      setBusy(true);
      try {
        await photoboxApi(`promo-codes/${promo.id}`, { method: 'PATCH', body: { name: cleanName, expiredDate, isUseExpiredDate: useExpiry } });
        await syncPopup(promo.id, { name: cleanName, type, value, prefix, expiry: useExpiry ? expiry : '' });
        onDone(promo, true);
      } catch (err) {
        setError(err?.message || 'Gagal menyimpan voucher.');
        setBusy(false);
      }
      return;
    }

    const cleanPrefix = prefix.trim().toUpperCase();
    const numValue = Number(value);
    const numTotal = Number(total);
    if (!Number.isFinite(numValue) || numValue <= 0) return setError('Nilai potongan harus lebih dari 0.');
    if (type === PERCENT && numValue > 100) return setError('Potongan persentase maksimal 100.');
    if (!Number.isInteger(numTotal) || numTotal < 1 || numTotal > MAX_TOTAL) return setError(`Jumlah kode harus 1 sampai ${MAX_TOTAL}.`);
    // Kode dibentuk "PREFIX-XXXXXX" dan kolom kode di database maksimal 20 karakter, jadi prefix maksimal 13.
    if (!/^[A-Z0-9]{1,13}$/.test(cleanPrefix)) return setError('Prefix hanya huruf dan angka, maksimal 13 karakter.');

    setError('');
    setBusy(true);
    try {
      const created = await photoboxApi('promo-codes', {
        method: 'POST',
        body: { name: cleanName, type, value: String(numValue), total: numTotal, prefix: cleanPrefix, expiredDate, isUseExpiredDate: useExpiry },
      });
      await syncPopup(created.id, { name: cleanName, type, value: String(numValue), prefix: cleanPrefix, expiry: useExpiry ? expiry : '' });
      onDone(created, false);
    } catch (err) {
      setError(err?.message || 'Gagal membuat voucher.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 max-w-3xl">
      <PageHeader title={isEdit ? 'Ubah Voucher' : 'Buat Voucher'} onBack={onCancel} sticky actions={<FormActions onCancel={onCancel} busy={busy} saveLabel={isEdit ? 'Simpan perubahan' : 'Buat voucher'} />} />
      <FormError error={error} />

      <Section>
        <div className="space-y-5">
          <Input label="Nama voucher *" value={name} onChange={(e) => setName(e.target.value)} placeholder="Promo Akhir Tahun" autoFocus maxLength={255} helper="Nama dan prefix tidak boleh sama dengan voucher lain." />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <CustomListbox
              label="Jenis potongan *"
              options={[
                { value: PERCENT, label: 'Persentase (%)' },
                { value: NOMINAL, label: 'Nominal (Rp)' },
              ]}
              value={type}
              onChange={isEdit ? () => {} : setType}
            />
            <Input
              label={type === PERCENT ? 'Besar potongan (%) *' : 'Besar potongan (Rp) *'}
              value={type === NOMINAL && /^\d+$/.test(value) ? formatThousand(value) : value}
              onChange={(e) => setValue(type === NOMINAL ? e.target.value.replace(/\D/g, '') : e.target.value.replace(/[^\d.]/g, ''))}
              inputMode={type === NOMINAL ? 'numeric' : 'decimal'}
              placeholder={type === PERCENT ? '10' : '5.000'}
              disabled={isEdit}
            />
            <Input label={`Jumlah kode * (maks ${MAX_TOTAL})`} value={total} onChange={(e) => setTotal(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="50" disabled={isEdit} />
            <Input label="Prefix kode *" value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="AKHIRTAHUN" maxLength={13} disabled={isEdit} helper={`Contoh kode: ${prefix || 'PREFIX'}-A1B2C3`} />
          </div>
          {isEdit && <p className="text-xs text-ink-500">Jenis, besar potongan, jumlah kode, dan prefix tidak dapat diubah setelah voucher dibuat.</p>}

          <div className="space-y-3 pt-4 border-t border-line">
            <label className="flex items-center gap-3 min-h-10 cursor-pointer select-none">
              <input type="checkbox" checked={useExpiry} onChange={(e) => setUseExpiry(e.target.checked)} className="size-5 accent-yellow-500" />
              <span className="text-sm font-medium text-ink-900">Batasi masa berlaku</span>
            </label>
            {useExpiry && (
              <div className="max-w-xs">
                <DateInput label="Berlaku sampai" value={expiry} onChange={setExpiry} min={isEdit ? undefined : todayYmd()} helper="Kode tidak berlaku lagi mulai tanggal ini." />
              </div>
            )}
          </div>
        </div>
      </Section>

      <Section title="Popup promo" description="Tampilkan voucher ini sebagai popup di landing page memoribox.id. Masa tayang mengikuti masa berlaku voucher.">
        <div className="space-y-4">
          <label className="flex items-center gap-3 min-h-10 cursor-pointer select-none">
            <input type="checkbox" checked={popup.on} disabled={popupLoading} onChange={(e) => setPop({ on: e.target.checked })} className="size-5 accent-yellow-500" />
            <span className="text-sm font-medium text-ink-900">Tampilkan sebagai popup dari bawah layar</span>
          </label>

          {popup.on && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-4 min-w-0">
                <Input label="Judul popup" value={popup.title} onChange={(e) => setPop({ title: e.target.value })} placeholder={name || 'Promo Akhir Tahun'} maxLength={80} />
                <label className="block">
                  <span className="block text-xs font-bold text-ink-700 tracking-wide mb-1.5">Isi singkat</span>
                  <textarea rows={3} value={popup.body} onChange={(e) => setPop({ body: e.target.value })} placeholder="Pakai kode promo ini sebelum periodenya berakhir." maxLength={200} className="w-full rounded-lg border border-ink-300 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-500 focus:outline-none focus:border-yellow-500" />
                </label>
                <Input label="Kode yang ditampilkan" value={popup.code} onChange={(e) => setPop({ code: e.target.value.toUpperCase() })} placeholder={prefix || 'PREFIX'} maxLength={20} helper="Kode ini yang disalin pengunjung. Kosong = prefix voucher." />
                <div className="grid grid-cols-2 gap-4">
                  <Input label="Teks tombol" value={popup.buttonText} onChange={(e) => setPop({ buttonText: e.target.value })} placeholder="Pakai promo" maxLength={30} />
                  <CustomListbox label="Ditampilkan untuk" options={POPUP_AUDIENCE} value={popup.audience} onChange={(v) => setPop({ audience: v })} />
                </div>
              </div>

              <div className="min-w-0">
                <p className="text-xs font-bold text-ink-700 tracking-wide mb-1.5">Pratinjau</p>
                <div className="rounded-2xl border border-line bg-white shadow-card p-5">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-yellow-800">Promo</p>
                  <p className="mt-1 font-heading font-bold text-lg text-ink-900 wrap-break-word">{popup.title.trim() || name || 'Judul popup'}</p>
                  <p className="mt-3 font-heading font-bold text-2xl text-ink-900">
                    {type === PERCENT ? `Diskon ${Number(value) || 0}%` : `Potongan ${formatRupiah(Number(value) || 0)}`}
                  </p>
                  <p className="mt-2 text-sm text-ink-700 wrap-break-word">{popup.body.trim() || DEFAULT_PROMO_BODY}</p>
                  {useExpiry && expiry && <p className="mt-2 text-xs text-ink-500">Promo berlaku sampai {formatDate(expiry, { shortMonth: true })}</p>}
                  <div className="mt-3 rounded-lg border border-line bg-bg px-3 min-h-10 flex items-center font-bold text-ink-900 break-all">{popup.code.trim() || prefix || 'KODE'}</div>
                  <div className="mt-2 rounded-lg bg-yellow-500 text-ink-900 font-bold text-sm min-h-11 flex items-center justify-center">{popup.buttonText.trim() || 'Pakai promo'}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </Section>
    </form>
  );
}

export default function AdminPhotoboxVouchers() {
  const { confirm } = useModal();
  const [view, setView] = useState({ name: 'list' }); // list | form {promo} | codes {promo}
  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(keyword.trim());
      setPage(0);
    }, 400);
    return () => clearTimeout(t);
  }, [keyword]);

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError('');
    photoboxApi('promo-codes', { query: { keyword: query, page, size: PAGE_SIZE, sort: 'createdAt,desc' }, signal: controller.signal })
      .then((res) => {
        setResult(res);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError(err?.message || 'Gagal memuat daftar voucher.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [query, page, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const handleDelete = async (promo) => {
    const ok = await confirm({
      title: `Hapus voucher "${promo.name}"?`,
      message: 'Seluruh kode di voucher ini tidak akan bisa dipakai lagi. Riwayat transaksi yang sudah memakainya tetap tersimpan. Tindakan ini tidak dapat dibatalkan.',
      confirmText: 'Hapus voucher',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await photoboxApi(`promo-codes/${promo.id}`, { method: 'DELETE' });
      // Popup milik voucher ini ikut dibersihkan; bila gagal, voucher tetap terhapus (popup bisa dihapus dari menu Popup).
      readPopupItems()
        .then((items) => (items.some((p) => p.voucherId === String(promo.id)) ? writePopupItems(removeVoucherPopup(items, promo.id)) : undefined))
        .catch(() => {});
      toast.success('Voucher dihapus');
      reload();
    } catch (err) {
      toast.error(err?.message || 'Gagal menghapus voucher.');
    }
  };

  if (view.name === 'form') {
    return (
      <div className="pb-24 lg:pb-0">
        <VoucherForm
          key={view.promo?.id ?? 'new'}
          promo={view.promo}
          onCancel={() => setView({ name: 'list' })}
          onDone={(saved, edited) => {
            toast.success(edited ? 'Voucher diperbarui' : `Voucher "${saved.name}" dibuat (${saved.total} kode)`);
            setPage(0);
            reload();
            // Voucher baru langsung menampilkan kodenya agar bisa disalin atau dicetak.
            setView(edited ? { name: 'list' } : { name: 'codes', promo: saved });
          }}
        />
      </div>
    );
  }

  if (view.name === 'codes') {
    return <CodesView key={view.promo.id} promo={view.promo} onBack={() => setView({ name: 'list' })} />;
  }

  const items = result?.content || [];
  const totalPages = result?.page?.totalPages ?? 1;
  const totalElements = result?.page?.totalElements ?? items.length;

  const columns = [
    {
      key: 'name',
      header: 'Voucher',
      render: (p) => (
        <div className="min-w-0">
          <p className="font-bold truncate">{p.name}</p>
          <p className="text-xs text-ink-500 font-mono">{p.prefix}</p>
        </div>
      ),
    },
    { key: 'value', header: 'Potongan', render: (p) => <span className="font-bold">{valueText(p)}</span> },
    { key: 'type', header: 'Jenis', render: (p) => <Badge variant="neutral" size="sm">{PROMO_TYPES[p.type] || p.type}</Badge> },
    { key: 'total', header: 'Jumlah kode', render: (p) => `${p.total} kode` },
    { key: 'expiry', header: 'Berlaku sampai', render: (p) => <span className="text-ink-700">{expiryText(p)}</span> },
  ];

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader title="Voucher" actions={<Button icon={FiPlus} onClick={() => setView({ name: 'form', promo: null })}>Buat Voucher</Button>} />
      <div className="max-w-sm">
        <Input icon={FiSearch} placeholder="Cari nama voucher" value={keyword} onChange={(e) => setKeyword(e.target.value)} aria-label="Cari voucher" />
      </div>

      {error ? (
        <ErrorState title="Gagal memuat voucher" message={error} onRetry={reload} />
      ) : loading ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyBlock
          icon={FiTag}
          title={query ? 'Voucher tidak ditemukan' : 'Belum ada voucher'}
          text={query ? 'Coba kata kunci lain.' : 'Buat voucher pertama untuk memberi potongan harga.'}
          action={!query && <Button icon={FiPlus} onClick={() => setView({ name: 'form', promo: null })}>Buat Voucher</Button>}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={items}
          rowKey={(p) => p.id}
          onRowClick={(p) => setView({ name: 'codes', promo: p })}
          rowActions={(p) => (
            <>
              <IconButton icon={FiEye} label={`Buka kode ${p.name}`} onClick={() => setView({ name: 'codes', promo: p })} />
              <IconButton icon={FiEdit2} label={`Ubah ${p.name}`} onClick={() => setView({ name: 'form', promo: p })} />
              <IconButton icon={FiTrash2} label={`Hapus ${p.name}`} tone="danger" onClick={() => handleDelete(p)} />
            </>
          )}
          renderCard={(p) => (
            <div className="flex items-stretch">
              <button type="button" onClick={() => setView({ name: 'codes', promo: p })} className="flex-1 min-w-0 flex items-center gap-3 px-4 py-3 text-left cursor-pointer">
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-ink-900 truncate">{p.name}</span>
                  <span className="block text-xs text-ink-500 truncate">{p.prefix} · {p.total} kode · {expiryText(p)}</span>
                </span>
                <span className="flex flex-col items-end gap-1 shrink-0">
                  <span className="text-sm font-heading font-bold text-ink-900">{valueText(p)}</span>
                  <Badge variant="neutral" size="sm">{PROMO_TYPES[p.type] || p.type}</Badge>
                </span>
              </button>
              <div className="flex flex-col justify-center pr-1">
                <IconButton icon={FiEye} label={`Buka kode ${p.name}`} onClick={() => setView({ name: 'codes', promo: p })} />
                <IconButton icon={FiEdit2} label={`Ubah ${p.name}`} onClick={() => setView({ name: 'form', promo: p })} />
                <IconButton icon={FiTrash2} label={`Hapus ${p.name}`} tone="danger" onClick={() => handleDelete(p)} />
              </div>
            </div>
          )}
        />
      )}

      {!error && !loading && <Pager page={page} totalPages={totalPages} totalElements={totalElements} label="voucher" onPage={setPage} />}
    </div>
  );
}
