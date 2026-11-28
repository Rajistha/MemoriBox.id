import React from 'react';

/**
 * Penanda memuat: spinner cincin kuning di tengah. Server-safe, jadi bisa dipakai di loading.jsx maupun komponen klien.
 * `fullscreen` = menutupi satu layar penuh. Untuk pengguna yang memilih kurangi gerakan, putarannya diperlambat (bukan dihentikan)
 * agar tetap jelas bahwa halaman sedang memuat.
 */
export default function BrandLoader({ label = 'Memuat', fullscreen = true, className = '' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center justify-center bg-white ${fullscreen ? 'min-h-screen' : 'py-20'} ${className}`}
    >
      <span
        aria-hidden="true"
        className="size-12 rounded-full border-4 border-yellow-200 border-t-yellow-500 animate-spin motion-reduce:[animation-duration:2.5s]"
      />
      <span className="sr-only">{label}</span>
    </div>
  );
}
