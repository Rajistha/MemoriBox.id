'use client';

import React, { useState } from 'react';
import { PageHeader, Section, Field, FormActions, FormError } from '@/components/admin/PhotoboxUi';
import { formatNumberWithDots } from '@/lib/utils';

const num = (v) => parseInt(String(v ?? '').replace(/\D/g, ''), 10) || 0;

/**
 * Halaman pengaturan skema harga & bagi hasil acara (dibuka dari ikon pengaturan).
 * Mode Voucher: bagi hasil = jumlah sesi voucher x bagi hasil per voucher.
 * Mode Persentase: bagi hasil = persentase dari pemasukan sesi.
 * onClose(true) dipanggil setelah berhasil menyimpan, onClose(false) saat dibatalkan.
 */
export default function PricingConfigForm({ event, onSave, onClose }) {
  const [mode, setMode] = useState(event.pricing_mode === 'percent' ? 'percent' : 'voucher');
  const [f, setF] = useState({
    voucher_price: formatNumberWithDots(event.voucher_price),
    no_voucher_price: formatNumberWithDots(event.no_voucher_price),
    session_price: formatNumberWithDots(event.session_price),
    print_price: formatNumberWithDots(event.print_price),
    share_per_voucher: formatNumberWithDots(event.share_per_voucher),
    share_percent: String(event.share_percent ?? 0),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const money = (key) => ({
    value: f[key] === '0' ? '' : f[key],
    inputMode: 'numeric',
    onChange: (e) => setF({ ...f, [key]: formatNumberWithDots(e.target.value) === '0' ? '' : formatNumberWithDots(e.target.value) }),
    placeholder: '0',
  });

  const submit = async (e) => {
    e.preventDefault();
    const percent = Number(String(f.share_percent).replace(',', '.')) || 0;
    if (percent < 0 || percent > 100) return setError('Persentase harus antara 0 dan 100.');
    setError('');
    setBusy(true);
    try {
      await onSave({
        pricing_mode: mode,
        voucher_price: num(f.voucher_price),
        no_voucher_price: num(f.no_voucher_price),
        session_price: num(f.session_price),
        print_price: num(f.print_price),
        share_per_voucher: num(f.share_per_voucher),
        share_percent: percent,
      });
      onClose(true);
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan pengaturan.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 max-w-2xl">
      <PageHeader title="Harga & bagi hasil" subtitle={event.name} onBack={() => onClose(false)} sticky actions={<FormActions onCancel={() => onClose(false)} busy={busy} saveLabel="Simpan" />} />
      <FormError error={error} />

      <Section title="Skema" description="Pilih cara menghitung pemasukan dan bagi hasil.">
        <div className="flex p-1 bg-bg border border-line rounded-lg" role="tablist" aria-label="Mode skema">
          {[
            ['voucher', 'Mode Voucher'],
            ['percent', 'Mode Persentase'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => setMode(value)}
              className={`flex-1 h-10 rounded-md text-sm font-bold transition-colors cursor-pointer ${mode === value ? 'bg-yellow-500 text-ink-900' : 'text-ink-700 hover:bg-white'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Harga & bagi hasil" description={mode === 'voucher' ? 'Bagi hasil = jumlah sesi voucher × bagi hasil per voucher.' : 'Bagi hasil = persentase dari total pemasukan sesi.'}>
        {mode === 'voucher' ? (
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Harga voucher (Rp)" {...money('voucher_price')} />
            <Field label="Harga non-voucher (Rp)" {...money('no_voucher_price')} />
            <Field label="Biaya cetak tambahan (Rp)" {...money('print_price')} />
            <Field label="Bagi hasil per voucher (Rp)" {...money('share_per_voucher')} />
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Tarif per sesi (Rp)" {...money('session_price')} />
            <Field label="Biaya cetak tambahan (Rp)" {...money('print_price')} />
            <Field label="Bagi hasil (% dari pemasukan)" inputMode="decimal" value={f.share_percent} onChange={(e) => setF({ ...f, share_percent: e.target.value })} placeholder="0" />
          </div>
        )}
      </Section>
    </form>
  );
}
