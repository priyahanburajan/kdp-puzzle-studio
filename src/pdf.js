// A small PDF writer for print interiors. Pages are lists of drawing
// operations in points, measured from the top-left corner of the page.
// Fonts are embedded in full (not subset), as KDP recommends.

import { toWinAnsi } from './ttf.js';

const enc = (s) => {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
};
const num = (v) => {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
};

function pdfString(bytes) {
  let s = '(';
  for (const b of bytes) {
    if (b === 0x28 || b === 0x29 || b === 0x5c) s += '\\' + String.fromCharCode(b);
    else s += String.fromCharCode(b);
  }
  return s + ')';
}

function infoString(text) {
  // UTF-16BE with BOM, written as hex, so any title survives.
  let hex = 'FEFF';
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0);
    const units = cp > 0xffff
      ? [0xd800 + ((cp - 0x10000) >> 10), 0xdc00 + ((cp - 0x10000) & 0x3ff)]
      : [cp];
    for (const u of units) hex += u.toString(16).padStart(4, '0').toUpperCase();
  }
  return `<${hex}>`;
}

/** Turns one page's operations into a PDF content stream. */
export function contentStream(ops, pageHeight, fonts) {
  const y = (v) => pageHeight - v;
  const out = [];
  for (const op of ops) {
    const gray = op.gray ?? 0;
    switch (op.op) {
      case 'line': {
        out.push('q', `${num(gray)} G`, `${num(op.w ?? 0.5)} w`, op.cap === 'round' ? '1 J' : '0 J');
        if (op.dash) out.push(`[${op.dash.map(num).join(' ')}] 0 d`);
        out.push(`${num(op.x1)} ${num(y(op.y1))} m ${num(op.x2)} ${num(y(op.y2))} l S`, 'Q');
        break;
      }
      case 'polyline': {
        if (!op.points.length) break;
        out.push('q', `${num(gray)} G`, `${num(op.w ?? 1)} w`, '1 J 1 j');
        const [first, ...rest] = op.points;
        out.push(`${num(first[0])} ${num(y(first[1]))} m`);
        for (const [px, py] of rest) out.push(`${num(px)} ${num(y(py))} l`);
        out.push('S', 'Q');
        break;
      }
      case 'rect': {
        out.push('q');
        const path = `${num(op.x)} ${num(y(op.y + op.h))} ${num(op.w)} ${num(op.h)} re`;
        if (op.fill !== undefined && op.fill !== null) out.push(`${num(op.fill)} g`, path, 'f');
        if (op.stroke) out.push(`${num(gray)} G`, `${num(op.stroke)} w`, path, 'S');
        out.push('Q');
        break;
      }
      case 'dots': {
        // Many small round dots in one path: each is a very short line with
        // round caps, far smaller in the file than a circle drawn with curves.
        if (!op.points.length) break;
        out.push('q', `${num(gray)} G`, `${num(op.d)} w`, '1 J');
        for (const [px, py] of op.points) out.push(`${num(px)} ${num(y(py))} m ${num(px + 0.01)} ${num(y(py))} l`);
        out.push('S', 'Q');
        break;
      }
      case 'circle': {
        const k = 0.5523 * op.r, cx = op.cx, cy = y(op.cy), r = op.r;
        const path = [
          `${num(cx + r)} ${num(cy)} m`,
          `${num(cx + r)} ${num(cy + k)} ${num(cx + k)} ${num(cy + r)} ${num(cx)} ${num(cy + r)} c`,
          `${num(cx - k)} ${num(cy + r)} ${num(cx - r)} ${num(cy + k)} ${num(cx - r)} ${num(cy)} c`,
          `${num(cx - r)} ${num(cy - k)} ${num(cx - k)} ${num(cy - r)} ${num(cx)} ${num(cy - r)} c`,
          `${num(cx + k)} ${num(cy - r)} ${num(cx + r)} ${num(cy - k)} ${num(cx + r)} ${num(cy)} c`,
        ].join(' ');
        out.push('q');
        if (op.fill !== undefined && op.fill !== null) out.push(`${num(op.fill)} g`, path, 'f');
        if (op.stroke) out.push(`${num(gray)} G`, `${num(op.stroke)} w`, path, 'S');
        out.push('Q');
        break;
      }
      case 'text': {
        const font = op.font === 'bold' ? fonts.bold : fonts.regular;
        const width = font.metrics.measure(op.text, op.size);
        let x = op.x;
        if (op.align === 'center') x -= width / 2;
        else if (op.align === 'right') x -= width;
        out.push('BT', `${num(gray)} g`, `/${font.name} ${num(op.size)} Tf`,
          `${num(x)} ${num(y(op.y))} Td`, `${pdfString(toWinAnsi(op.text))} Tj`, 'ET');
        break;
      }
      default:
        throw new Error(`Unknown drawing operation "${op.op}"`);
    }
  }
  return out.join('\n');
}

/**
 * Builds the PDF bytes.
 * pages: [{ ops }], size: { width, height } in points,
 * fonts: { regular, bold } parsed with parseTTF,
 * deflate: optional async function(Uint8Array) -> Uint8Array (zlib format).
 */
export async function buildPdf({ pages, size, fonts, info = {}, deflate = null }) {
  const objects = []; // index = object number - 1; each is an array of byte chunks
  const add = () => { objects.push(null); return objects.length; };
  const set = (n, ...chunks) => { objects[n - 1] = chunks.map((c) => (typeof c === 'string' ? enc(c) : c)); };

  const stream = async (dict, bytes, extra = '') => {
    let body = bytes, filter = '';
    if (deflate) {
      body = await deflate(bytes);
      filter = ' /Filter /FlateDecode';
    }
    return [`<< ${dict}${filter} /Length ${body.length}${extra} >>\nstream\n`, body, '\nendstream'];
  };

  const catalog = add();
  const pagesObj = add();
  const infoObj = add();

  const fontRefs = {};
  const fontEntries = [['F1', fonts.regular], ['F2', fonts.bold]];
  for (const [name, metrics] of fontEntries) {
    const fileObj = add(), descObj = add(), fontObj = add();
    set(fileObj, ...(await stream('', metrics.data, ` /Length1 ${metrics.data.length}`)));
    const flags = (metrics.isFixedPitch ? 1 : 0) | 32 | (metrics.italicAngle ? 64 : 0); // nonsymbolic
    set(descObj, `<< /Type /FontDescriptor /FontName /${metrics.postScriptName} /Flags ${flags} ` +
      `/FontBBox [${metrics.bbox.join(' ')}] /ItalicAngle ${num(metrics.italicAngle)} ` +
      `/Ascent ${metrics.ascent} /Descent ${metrics.descent} /CapHeight ${metrics.capHeight} ` +
      `/StemV ${metrics.bold ? 140 : 80} /FontWeight ${metrics.weight} /FontFile2 ${fileObj} 0 R >>`);
    set(fontObj, `<< /Type /Font /Subtype /TrueType /BaseFont /${metrics.postScriptName} ` +
      `/FirstChar 32 /LastChar 255 /Widths [${metrics.widths.join(' ')}] ` +
      `/Encoding /WinAnsiEncoding /FontDescriptor ${descObj} 0 R >>`);
    fontRefs[name] = fontObj;
  }
  const fontSet = { regular: { name: 'F1', metrics: fonts.regular }, bold: { name: 'F2', metrics: fonts.bold } };

  const pageObjs = [];
  for (const page of pages) {
    const contentObj = add(), pageObj = add();
    const text = contentStream(page.ops, size.height, fontSet);
    set(contentObj, ...(await stream('', enc(text))));
    set(pageObj, `<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${num(size.width)} ${num(size.height)}] ` +
      `/TrimBox [0 0 ${num(size.width)} ${num(size.height)}] ` +
      `/Resources << /Font << /F1 ${fontRefs.F1} 0 R /F2 ${fontRefs.F2} 0 R >> >> /Contents ${contentObj} 0 R >>`);
    pageObjs.push(pageObj);
  }
  set(pagesObj, `<< /Type /Pages /Kids [${pageObjs.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjs.length} >>`);
  set(catalog, `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`);
  const infoParts = [];
  if (info.title) infoParts.push(`/Title ${infoString(info.title)}`);
  if (info.author) infoParts.push(`/Author ${infoString(info.author)}`);
  if (info.subject) infoParts.push(`/Subject ${infoString(info.subject)}`);
  const d = info.date || new Date();
  const pad = (v) => String(v).padStart(2, '0');
  infoParts.push(`/CreationDate (D:${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z)`);
  set(infoObj, `<< ${infoParts.join(' ')} >>`);

  // Assemble with a cross-reference table.
  const header = enc('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const chunks = [header];
  let offset = header.length;
  const offsets = [];
  objects.forEach((parts, i) => {
    offsets.push(offset);
    const head = enc(`${i + 1} 0 obj\n`), tail = enc('\nendobj\n');
    chunks.push(head, ...parts, tail);
    offset += head.length + parts.reduce((s, p) => s + p.length, 0) + tail.length;
  });
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) xref += `${String(o).padStart(10, '0')} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${infoObj} 0 R >>\nstartxref\n${offset}\n%%EOF\n`;
  chunks.push(enc(xref));

  const total = chunks.reduce((s, c) => s + c.length, 0);
  const pdf = new Uint8Array(total);
  let p = 0;
  for (const c of chunks) { pdf.set(c, p); p += c.length; }
  return pdf;
}
