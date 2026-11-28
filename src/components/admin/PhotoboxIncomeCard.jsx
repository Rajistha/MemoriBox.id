'use client';

import React, { useState, useEffect } from 'react';
import { FiCamera } from 'react-icons/fi';
import { formatRupiah } from '@/lib/utils';
import { photoboxApi } from '@/lib/photobox';

const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/**
 * Kartu baca-saja untuk halaman Kas: pendapatan mesin photobox bulan ini, diambil dari backend photobox.
 * Tidak masuk ke perhitungan laba Kas (database tetap terpisah). Bila integrasi belum aktif atau gagal, kartu disembunyikan.
 */
export default function PhotoboxIncomeCard() {
  const [data, setData] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const now = new Date();
    photoboxApi('dashboards', { query: { month: now.getMonth() + 1, year: now.getFullYear(), branchInformationId: 0 }, signal: controller.signal })
      .then(setData)
      .catch(() => {});
    return () => controller.abort();
  }, []);

  if (!data) return null;
  const now = new Date();

  return (
    <div className="bg-white border border-line rounded-xl p-4 flex items-center gap-4">
      <span className="size-11 rounded-lg bg-yellow-100 text-yellow-800 flex items-center justify-center shrink-0">
        <FiCamera size={20} aria-hidden="true" />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold text-ink-500 tracking-wide">Pendapatan mesin photobox · {MONTH_NAMES[now.getMonth()]} {now.getFullYear()}</p>
        <p className="text-xl font-heading font-bold text-ink-900 truncate">{formatRupiah(data.totalIncome)}</p>
        <p className="text-xs text-ink-500">{data.totalTransaction} transaksi · tidak masuk hitungan laba</p>
      </div>
    </div>
  );
}
