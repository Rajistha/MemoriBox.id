// Utilitas ekspor CSV di sisi client (tanpa library). Berkas memakai BOM UTF-8 dan pemisah titik koma agar terbuka rapi di Excel Indonesia.

const SEPARATOR = ';';

/** Mengamankan satu sel: kutip ganda, dan awalan rumus (=, +, -, @) dinetralkan agar tidak dieksekusi Excel. */
const cell = (value) => {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text) && Number.isNaN(Number(text))) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** `columns`: [{ header, value: (row) => any }]. Mengembalikan teks CSV. */
export function toCsv(rows, columns) {
  const head = columns.map((c) => cell(c.header)).join(SEPARATOR);
  const body = rows.map((r) => columns.map((c) => cell(c.value(r))).join(SEPARATOR));
  return [head, ...body].join('\r\n');
}

/** Mengunduh teks sebagai berkas lewat tautan sementara (bukan window.open). */
export function downloadTextFile(filename, content, mime = 'text/csv') {
  const blob = new Blob(['﻿', content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
