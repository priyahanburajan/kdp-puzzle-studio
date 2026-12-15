// Reads the few TrueType tables needed to embed a font in a PDF and to
// measure text: metrics, the character map and glyph widths.

// Windows-1252 ("WinAnsi") code points 0x80-0x9F; the rest match Latin-1.
const WIN_ANSI_HIGH = {
  0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x0192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020,
  0x87: 0x2021, 0x88: 0x02c6, 0x89: 0x2030, 0x8a: 0x0160, 0x8b: 0x2039, 0x8c: 0x0152,
  0x8e: 0x017d, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022,
  0x96: 0x2013, 0x97: 0x2014, 0x98: 0x02dc, 0x99: 0x2122, 0x9a: 0x0161, 0x9b: 0x203a,
  0x9c: 0x0153, 0x9e: 0x017e, 0x9f: 0x0178,
};

/** Unicode code point for each WinAnsi byte 32..255 (undefined = unused). */
export const WIN_ANSI = [];
for (let b = 32; b <= 255; b++) {
  if (b >= 0x80 && b <= 0x9f) WIN_ANSI[b] = WIN_ANSI_HIGH[b];
  else if (b !== 127) WIN_ANSI[b] = b;
}
const UNICODE_TO_BYTE = new Map();
WIN_ANSI.forEach((u, b) => { if (u !== undefined) UNICODE_TO_BYTE.set(u, b); });

/** Converts text to WinAnsi bytes; characters outside it become "?". */
export function toWinAnsi(text) {
  const out = [];
  for (const ch of String(text).normalize('NFC')) {
    const cp = ch.codePointAt(0);
    out.push(UNICODE_TO_BYTE.has(cp) ? UNICODE_TO_BYTE.get(cp) : 63);
  }
  return out;
}

export function parseTTF(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const u16 = (o) => view.getUint16(o);
  const i16 = (o) => view.getInt16(o);
  const u32 = (o) => view.getUint32(o);
  const tag = (o) => String.fromCharCode(data[o], data[o + 1], data[o + 2], data[o + 3]);

  const version = u32(0);
  if (version !== 0x00010000 && tag(0) !== 'true') {
    throw new Error('Only TrueType (glyf) fonts can be embedded; this file is not one.');
  }
  const tables = {};
  const numTables = u16(4);
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    tables[tag(rec)] = { offset: u32(rec + 8), length: u32(rec + 12) };
  }
  for (const t of ['head', 'hhea', 'hmtx', 'cmap', 'maxp', 'glyf']) {
    if (!tables[t]) throw new Error(`Font is missing the "${t}" table.`);
  }

  const head = tables.head.offset;
  const unitsPerEm = u16(head + 18);
  const bbox = [i16(head + 36), i16(head + 38), i16(head + 40), i16(head + 42)];
  const macStyle = u16(head + 44);

  const hhea = tables.hhea.offset;
  const ascender = i16(hhea + 4);
  const descender = i16(hhea + 6);
  const lineGap = i16(hhea + 8);
  const numberOfHMetrics = u16(hhea + 34);

  let capHeight = Math.round(ascender * 0.7);
  let weight = 400;
  let fsType = 0;
  if (tables['OS/2']) {
    const os2 = tables['OS/2'].offset;
    const ver = u16(os2);
    weight = u16(os2 + 4);
    fsType = u16(os2 + 8);
    if (ver >= 2) capHeight = i16(os2 + 88);
  }
  // fsType bit 1 (value 2) = restricted licence: may not be embedded.
  if (fsType & 0x0002) throw new Error('This font does not allow embedding.');

  let italicAngle = 0, isFixedPitch = 0;
  if (tables.post) {
    const post = tables.post.offset;
    italicAngle = i16(post + 4) + u16(post + 6) / 65536;
    isFixedPitch = u32(post + 12);
  }

  // PostScript name (name ID 6).
  let postScriptName = 'EmbeddedFont';
  if (tables.name) {
    const nm = tables.name.offset;
    const count = u16(nm + 2), strings = nm + u16(nm + 4);
    for (let i = 0; i < count; i++) {
      const r = nm + 6 + i * 12;
      const platform = u16(r), nameId = u16(r + 6), len = u16(r + 8), off = u16(r + 10);
      if (nameId !== 6) continue;
      let s = '';
      if (platform === 3 || platform === 0) {
        for (let k = 0; k < len; k += 2) s += String.fromCharCode(u16(strings + off + k));
      } else {
        for (let k = 0; k < len; k++) s += String.fromCharCode(data[strings + off + k]);
      }
      if (s) { postScriptName = s.replace(/[^A-Za-z0-9-]/g, ''); break; }
    }
  }

  // Advance widths by glyph id.
  const hmtx = tables.hmtx.offset;
  const advance = (gid) => u16(hmtx + 4 * Math.min(gid, numberOfHMetrics - 1));

  // Character map: Windows Unicode BMP (3,1) or Unicode (0,*), format 4.
  const cmap = tables.cmap.offset;
  let sub = -1;
  for (let i = 0; i < u16(cmap + 2); i++) {
    const r = cmap + 4 + i * 8;
    const platform = u16(r), encoding = u16(r + 2), off = u32(r + 4);
    if (u16(cmap + off) !== 4) continue;
    if ((platform === 3 && encoding === 1) || platform === 0) { sub = cmap + off; break; }
  }
  if (sub < 0) throw new Error('Font has no Unicode character map (format 4).');
  const segX2 = u16(sub + 6);
  const ends = sub + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
  const glyphFor = (cp) => {
    for (let s = 0; s < segX2; s += 2) {
      const end = u16(ends + s);
      if (cp > end) continue;
      const start = u16(starts + s);
      if (cp < start) return 0;
      const delta = i16(deltas + s);
      const ro = u16(ranges + s);
      if (ro === 0) return (cp + delta) & 0xffff;
      const g = u16(ranges + s + ro + 2 * (cp - start));
      return g === 0 ? 0 : (g + delta) & 0xffff;
    }
    return 0;
  };

  // Widths in PDF units (1/1000 em) for WinAnsi bytes 32..255.
  const scale = 1000 / unitsPerEm;
  const widths = [];
  for (let b = 32; b <= 255; b++) {
    const cp = WIN_ANSI[b];
    const gid = cp === undefined ? 0 : glyphFor(cp);
    widths.push(Math.round(advance(gid) * scale));
  }

  return {
    data,
    postScriptName,
    unitsPerEm,
    ascent: Math.round(ascender * scale),
    descent: Math.round(descender * scale),
    lineGap: Math.round(lineGap * scale),
    capHeight: Math.round(capHeight * scale),
    bbox: bbox.map((v) => Math.round(v * scale)),
    italicAngle,
    isFixedPitch: !!isFixedPitch,
    bold: weight >= 600 || !!(macStyle & 1),
    weight,
    widths, // index 0 = byte 32
    /** Width of text in points at the given size. */
    measure(text, size) {
      let w = 0;
      for (const b of toWinAnsi(text)) w += widths[b - 32] || 0;
      return (w * size) / 1000;
    },
  };
}
