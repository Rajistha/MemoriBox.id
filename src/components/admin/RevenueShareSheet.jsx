'use client';

import React, { memo } from 'react';
import { MEMORIBOX_LOGO_BASE64 } from '@/assets/logoBase64';
import { formatRupiah } from '@/lib/utils';
import { formatDateIndo } from '@/lib/invoiceUtils';
import { reportPeriodText, eventDates } from '@/lib/revenueShare';
import StampMark from '@/components/admin/StampMark';

const Label = ({ children }) => (
  <span className="text-[9px] uppercase font-bold tracking-[0.14em] text-ink-500 block">{children}</span>
);

const pct = (n) => `${Number(n.toFixed(2)).toString().replace('.', ',')}%`;

/**
 * Lembar A4 Laporan Bagi Hasil (#printable-document): lebar 794px, tinggi minimal 1123px.
 * Logo wajib Base64 tersemat agar html2canvas-pro bebas CORS tainting.
 * `sheetId` dikosongkan untuk salinan pratinjau tambahan agar id #printable-document tetap unik di halaman.
 */
function RevenueShareSheetBase({ report, calc, company = {}, scale = 1, sheetRef, sheetId = 'printable-document' }) {
  const boothText = report.branches.length ? report.branches.map((b) => b.name).join(', ') : '-';
  const profit = report.basis === 'profit';
  const firstPartner = calc.partners[0];
  const isEvent = report.mode === 'event';
  const periodText = reportPeriodText(report);
  const eventDayCount = isEvent ? eventDates(report.dateFrom, report.dateTo).length : 0;

  return (
    <div
      id={sheetId || undefined}
      ref={sheetRef}
      className="bg-white text-ink-900 shadow-float border border-line relative overflow-hidden"
      style={{
        width: '794px',
        minHeight: '1123px',
        padding: '44px 48px 36px',
        boxSizing: 'border-box',
        transform: `scale(${scale})`,
        transformOrigin: 'top left',
        '--selected-font': 'var(--font-body)',
      }}
    >
      <div className="absolute top-0 left-0 right-0 h-2 bg-yellow-500" />

      <div className="relative">
        {/* HEADER */}
        <div className="flex items-start justify-between gap-6">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={MEMORIBOX_LOGO_BASE64} alt="Memoribox" className="h-14 w-auto object-contain" />
            <div className="mt-2.5 text-[11px] text-ink-700 leading-relaxed">
              <p className="font-bold text-ink-900 text-xs">{company.name || 'MemoriBox.id'}</p>
              {company.address && <p>{company.address}</p>}
              {(company.phoneDisplay || company.whatsapp) && (
                <p>
                  WhatsApp <span className="font-mono text-ink-900">{company.phoneDisplay || `+${company.whatsapp}`}</span>
                  {company.email ? ` · ${company.email}` : ''}
                </p>
              )}
            </div>
          </div>
          <div className="text-right">
            <h2 className="text-[26px] font-black uppercase tracking-[0.12em] text-ink-900 leading-none">Bagi Hasil</h2>
            <p className="text-[10px] uppercase tracking-[0.18em] text-ink-500 mt-1.5">{isEvent ? 'Laporan Event' : 'Laporan Periode'}</p>
            <p className="font-mono text-sm font-bold text-ink-900 mt-2">{report.number || '-'}</p>
            {report.paidAt && (
              <p className="inline-block mt-2 border-2 border-ink-900 rounded-md px-2.5 py-1 text-[11px] font-black uppercase tracking-[0.16em] text-ink-900 bg-yellow-50">
                Lunas · {formatDateIndo(report.paidAt)}
              </p>
            )}
          </div>
        </div>

        {/* STRIP META */}
        <div className="grid grid-cols-3 mt-6 border-y-2 border-ink-900 divide-x divide-line">
          <div className="py-2 pr-3">
            <Label>{isEvent ? 'Tanggal event' : 'Periode'}</Label>
            <p className="text-xs font-semibold mt-0.5">{periodText}</p>
          </div>
          <div className="py-2 px-3">
            <Label>Tanggal Terbit</Label>
            <p className="text-xs font-semibold mt-0.5">{formatDateIndo(report.issueDate)}</p>
          </div>
          <div className="py-2 pl-3">
            <Label>Dihitung Dari</Label>
            <p className="text-xs font-semibold mt-0.5">{profit ? 'Keuntungan' : 'Total pemasukan'}</p>
          </div>
        </div>

        {/* PARA PIHAK */}
        <div className="grid grid-cols-2 gap-6 mt-5">
          <div>
            <Label>Kepada (Mitra)</Label>
            {calc.partners.length === 0 && <h3 className="text-[15px] font-bold mt-1">Nama mitra</h3>}
            {calc.partners.map((p) => (
              <div key={p.id} className="mt-1">
                <h3 className="text-[15px] font-bold leading-snug">{p.name || 'Nama mitra'}</h3>
                {(p.contact || p.address) && (
                  <p className="text-[11px] text-ink-700 leading-snug">{[p.contact, p.address].filter(Boolean).join(' · ')}</p>
                )}
              </div>
            ))}
          </div>
          <div>
            <Label>{isEvent ? 'Event' : 'Booth'}</Label>
            <h3 className="text-[15px] font-bold leading-snug mt-1">{isEvent ? report.eventName || '-' : boothText}</h3>
            <dl className="mt-2 text-[11px] space-y-0.5">
              <div className="flex gap-3"><dt className="w-20 text-ink-500">Transaksi</dt><dd className="font-semibold">{report.trx} berhasil</dd></div>
              {eventDayCount > 0 && <div className="flex gap-3"><dt className="w-20 text-ink-500">Durasi</dt><dd className="font-semibold">{eventDayCount} hari</dd></div>}
            </dl>
          </div>
        </div>

        {/* SOROTAN */}
        <div className="mt-6 border-2 border-ink-900 rounded-lg px-5 py-4 flex items-end justify-between gap-4 bg-yellow-50">
          <div>
            <Label>{calc.partners.length > 1 ? 'Total Bagian Mitra' : `Bagian Mitra${firstPartner ? ` (${pct(firstPartner.percent)})` : ''}`}</Label>
            <p className="text-[11px] text-ink-700 mt-1">Jumlah yang dibayarkan MemoriBox.id ke mitra</p>
          </div>
          <p className="font-mono text-[28px] font-black leading-none">{formatRupiah(calc.partnerTotal)}</p>
        </div>

        {/* RINCIAN */}
        <table className="w-full text-left border-collapse mt-6">
          <thead>
            <tr className="bg-ink-900 text-white text-[9px] font-bold uppercase tracking-[0.12em]">
              <th className="py-2 px-3">Rincian Perhitungan</th>
              <th className="py-2 px-3 text-right w-40">Jumlah</th>
            </tr>
          </thead>
          <tbody className="text-xs">
            <tr className="border-b border-line">
              <td className="py-2.5 px-3">
                <p className="font-bold text-[13px]">{isEvent ? 'Pemasukan event' : 'Pemasukan booth'}</p>
                <p className="text-[10.5px] text-ink-700 mt-0.5">{report.trx} transaksi</p>
              </td>
              <td className="py-2.5 px-3 text-right font-mono font-bold">{formatRupiah(calc.income)}</td>
            </tr>
            {calc.fee > 0 && (
              <tr className="border-b border-line">
                <td className="py-2.5 px-3">
                  <p className="font-bold text-[13px]">Potongan fee payment gateway</p>
                  <p className="text-[10.5px] text-ink-700 mt-0.5">{pct(calc.feePct)} dari pemasukan</p>
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-danger">-{formatRupiah(calc.fee)}</td>
              </tr>
            )}
            {calc.costs.map((c) => (
              <tr key={c.id} className="border-b border-line">
                <td className="py-2.5 px-3">
                  <p className="font-bold text-[13px]">{c.name || 'Biaya'}</p>
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-danger">-{formatRupiah(c.amount)}</td>
              </tr>
            ))}
            <tr className="border-b-2 border-ink-900 bg-yellow-50">
              <td className="py-2.5 px-3 font-extrabold text-[13px]">{profit ? 'Keuntungan bersih dibagi' : 'Omzet bersih dibagi'}</td>
              <td className="py-2.5 px-3 text-right font-mono font-extrabold text-[13px]">{formatRupiah(calc.base)}</td>
            </tr>
          </tbody>
        </table>

        {/* PEMBAGIAN */}
        <table className="w-full text-left border-collapse mt-5">
          <thead>
            <tr className="bg-ink-900 text-white text-[9px] font-bold uppercase tracking-[0.12em]">
              <th className="py-2 px-3">Pembagian</th>
              <th className="py-2 px-3 text-center w-24">Persen</th>
              <th className="py-2 px-3 text-right w-40">Jumlah</th>
            </tr>
          </thead>
          <tbody className="text-xs">
            {calc.partners.map((p) => (
              <tr key={p.id} className="border-b border-line">
                <td className="py-2.5 px-3 font-bold text-[13px]">{p.name || 'Mitra'}</td>
                <td className="py-2.5 px-3 text-center font-mono">{pct(p.percent)}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold">{formatRupiah(p.amount)}</td>
              </tr>
            ))}
            <tr className="border-b border-line">
              <td className="py-2.5 px-3 font-bold text-[13px]">{company.name || 'MemoriBox.id'}</td>
              <td className="py-2.5 px-3 text-center font-mono">{pct(calc.ownerPercent)}</td>
              <td className="py-2.5 px-3 text-right font-mono font-bold">{formatRupiah(calc.ownerAmount)}</td>
            </tr>
            <tr className="border-b-2 border-ink-900">
              <td className="py-2.5 px-3 font-extrabold text-[13px]">Total</td>
              <td className="py-2.5 px-3 text-center font-mono font-extrabold">100%</td>
              <td className="py-2.5 px-3 text-right font-mono font-extrabold">{formatRupiah(calc.base)}</td>
            </tr>
          </tbody>
        </table>

        {report.notes && (
          <div className="mt-5">
            <Label>Catatan</Label>
            <p className="text-[11px] text-ink-700 leading-relaxed mt-1 whitespace-pre-line">{report.notes}</p>
          </div>
        )}

        {/* TANDA TANGAN */}
        <div className="grid grid-cols-2 gap-12 mt-12 text-[11px]">
          <div>
            <Label>Dibuat oleh</Label>
            <div className="h-20 border-b border-ink-900 relative">
              {report.showStamp !== false && <StampMark shape={report.stampShape} />}
            </div>
            <p className="font-bold mt-1.5">{company.name || 'MemoriBox.id'}</p>
            <p className="text-ink-500">Tanggal: {formatDateIndo(report.issueDate)}</p>
          </div>
          <div>
            <Label>Diterima oleh</Label>
            <div className="h-20 border-b border-ink-900" />
            <p className="font-bold mt-1.5">{firstPartner?.name || 'Mitra'}</p>
            <p className="text-ink-500">Tanggal: ____________</p>
          </div>
        </div>

      </div>
    </div>
  );
}

const RevenueShareSheet = memo(RevenueShareSheetBase);
export default RevenueShareSheet;
