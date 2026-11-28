// Menyerialisasi data terstruktur (JSON-LD) untuk dipasang di <script type="application/ld+json">.
// Karakter "<" diganti urutan unicode agar teks dari admin (mis. "</script>") tidak bisa menutup tag script lebih awal.
const BACKSLASH = String.fromCharCode(92);
const LESS_THAN_ESCAPED = `${BACKSLASH}u003c`;

export const jsonLdString = (data) => JSON.stringify(data).replace(/</g, LESS_THAN_ESCAPED);
