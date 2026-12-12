import React from 'react';

/**
 * Cap stempel resmi (oval atau bulat) untuk lembar A4. Diletakkan di atas area tanda tangan; pembungkus induk harus `relative`.
 * Dipakai bersama oleh Invoice dan Bagi Hasil agar tampilannya seragam.
 */
export default function StampMark({ shape = 'oval' }) {
  return (
    <>
        {shape === 'oval' && (
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 pointer-events-none select-none z-10">
            <svg viewBox="0 0 200 120" width="152" className="text-yellow-700 -rotate-6 opacity-90">
              <defs>
                <path id="oval-stamp-top" d="M 45,36 A 60,14 0 0,1 155,36" fill="none" />
              </defs>
              <ellipse cx="100" cy="60" rx="95" ry="55" fill="none" stroke="currentColor" strokeWidth="2.5" />
              <ellipse cx="100" cy="60" rx="89" ry="49" fill="none" stroke="currentColor" strokeWidth="0.8" />
              <text fill="currentColor" fontSize="9.5" fontWeight="900" letterSpacing="2.2" fontFamily="sans-serif">
                <textPath href="#oval-stamp-top" startOffset="50%" textAnchor="middle">
                  MEMORIBOX
                </textPath>
              </text>
              <text x="100" y="44" fill="currentColor" fontSize="8" fontWeight="800" letterSpacing="2" textAnchor="middle" fontFamily="sans-serif">
                PHOTOBOOTH
              </text>
              <line x1="18" y1="52" x2="182" y2="52" stroke="currentColor" strokeWidth="1.2" />
              <line x1="18" y1="76" x2="182" y2="76" stroke="currentColor" strokeWidth="1.2" />
              <text x="100" y="66" fill="currentColor" fontSize="11" fontWeight="900" letterSpacing="2.5" textAnchor="middle" fontFamily="sans-serif">
                ★ MANAGEMENT ★
              </text>
              <text x="100" y="97" fill="currentColor" fontSize="11" fontWeight="900" textAnchor="middle" fontFamily="sans-serif">
                ★
              </text>
            </svg>
          </div>
        )}

        {shape === 'round' && (
          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 pointer-events-none select-none z-10">
            <svg viewBox="0 0 160 160" width="112" height="112" className="text-yellow-700 -rotate-6 opacity-90">
              <defs>
                <path id="round-stamp-top" d="M 36,48 A 50,50 0 0,1 124,48" fill="none" />
              </defs>
              <circle cx="80" cy="80" r="74" fill="none" stroke="currentColor" strokeWidth="2.5" />
              <circle cx="80" cy="80" r="69" fill="none" stroke="currentColor" strokeWidth="0.8" />
              <text fill="currentColor" fontSize="10" fontWeight="900" letterSpacing="2.2" fontFamily="sans-serif">
                <textPath href="#round-stamp-top" startOffset="50%" textAnchor="middle">
                  MEMORIBOX
                </textPath>
              </text>
              <text x="80" y="55" fill="currentColor" fontSize="8" fontWeight="800" letterSpacing="2" textAnchor="middle" fontFamily="sans-serif">
                PHOTOBOOTH
              </text>
              <line x1="18" y1="68" x2="142" y2="68" stroke="currentColor" strokeWidth="1.2" />
              <line x1="18" y1="94" x2="142" y2="94" stroke="currentColor" strokeWidth="1.2" />
              <text x="80" y="83" fill="currentColor" fontSize="11.5" fontWeight="900" letterSpacing="2.5" textAnchor="middle" fontFamily="sans-serif">
                ★ MANAGEMENT ★
              </text>
              <text x="80" y="124" fill="currentColor" fontSize="12" fontWeight="900" textAnchor="middle" fontFamily="sans-serif">
                ★
              </text>
            </svg>
          </div>
        )}
    </>
  );
}
