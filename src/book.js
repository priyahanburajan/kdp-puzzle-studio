// Turns book settings into laid-out pages that meet Amazon KDP's paperback
// rules: trim size, gutter by page count, minimum outside margins, an even
// page count of at least 24, and fully embedded fonts (see pdf.js).

import { generateSudoku, verifySudoku, sudokuSymbol } from './sudoku.js';
import { generateWordSearch, generateNumberSearch, verifyWordSearch, WORDSEARCH_LEVELS } from './wordsearch.js';
import { generateScramble, verifyScramble, SCRAMBLE_LEVELS } from './scramble.js';
import { generateMaze, verifyMaze, N, E, S, W } from './maze.js';
import { drawTemplate, TEMPLATES } from './templates.js';
import { THEMES } from './themes.js';

export const IN = 72; // points per inch

/** Trim sizes offered (width x height in inches). All are standard KDP sizes. */
export const TRIMS = {
  '5x8': [5, 8],
  '5.5x8.5': [5.5, 8.5],
  '6x9': [6, 9],
  '7x10': [7, 10],
  '8x10': [8, 10],
  '8.5x8.5': [8.5, 8.5],
  '8.5x11': [8.5, 11],
};

/** KDP minimum inside (gutter) margin by total page count, in inches. */
export const KDP_GUTTER = [
  [150, 0.375], [300, 0.5], [500, 0.625], [700, 0.75], [828, 0.875],
];
export const KDP_MIN_OUTSIDE = 0.25; // top, bottom and outside, no bleed
export const KDP_MIN_PAGES = 24;
export const KDP_MIN_FONT = 7; // points

export function kdpGutter(pages) {
  for (const [max, inches] of KDP_GUTTER) if (pages <= max) return inches;
  return null;
}

export function kdpMaxPages(trim) {
  // KDP lists 590 pages for 8.5 x 11 in on white paper; 828 for most sizes.
  return trim === '8.5x11' ? 590 : 828;
}

export function defaultSettings() {
  return {
    kind: 'puzzles', // 'puzzles' or 'notebook'
    type: 'sudoku', // 'sudoku', 'wordsearch', 'numbersearch', 'scramble', 'maze'
    sudokuSize: 9, // 6 (kids), 9 (classic) or 16 (1-9 and A-G)
    title: 'Sudoku Puzzle Book',
    subtitle: '100 puzzles with solutions',
    author: '',
    trim: '8.5x11',
    count: 100,
    level: 'progressive', // 'easy', 'medium', 'hard', 'progressive'
    perPage: 1, // 1 or 2 (sudoku and maze)
    largePrint: false,
    gridSize: 15, // word search and number search
    themes: THEMES, // word search and word scramble: [{ title, words }]
    pageNumbers: true,
    howTo: true,
    solutions: true,
    pattern: 'lined', // notebook: 'lined', 'dots', 'graph', 'blank', or a journal page:
    // 'reading-log', 'recipe', 'gratitude', 'habit'
    spacing: 'wide', // lined: 'wide', 'college', 'narrow'
    pages: 120, // notebook pages after the title page
    dateLine: false, // notebook: "Date" line at the top of each page
    seed: 'my-first-book',
  };
}

// ---------------------------------------------------------------- helpers

function wrap(text, width, size, font) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (font.measure(test, size) <= width || !line) line = test;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  return lines;
}

function levelFor(settings, index, total) {
  if (settings.level !== 'progressive') return settings.level;
  if (index < Math.ceil(total / 3)) return 'easy';
  if (index < Math.ceil((2 * total) / 3)) return 'medium';
  return 'hard';
}

// ---------------------------------------------------------------- puzzles

/** Makes every puzzle in the book and checks each one independently. */
export function makePuzzles(settings) {
  const items = [];
  const problems = [];
  const { type, count } = settings;
  if (type === 'wordsearch' || type === 'scramble') {
    const themes = (settings.themes || []).filter((t) => t && t.words && t.words.length);
    const n = Math.min(count, themes.length);
    const what = type === 'scramble' ? 'word scrambles' : 'word searches';
    if (n < count) problems.push(`Only ${themes.length} word lists were given, so the book has ${n} ${what}, not ${count}. Add more lists for more puzzles.`);
    for (let i = 0; i < n; i++) {
      const level = levelFor(settings, i, n);
      const args = { title: themes[i].title, words: themes[i].words, level, seed: `${settings.seed}:${i}` };
      try {
        items.push(type === 'scramble' ? generateScramble(args) : generateWordSearch({ ...args, size: settings.gridSize }));
      } catch (err) {
        throw new Error(`${themes[i].title || `List ${i + 1}`}: ${err.message}`);
      }
    }
  } else {
    for (let i = 0; i < count; i++) {
      const level = levelFor(settings, i, count);
      const seed = `${settings.seed}:${i}`;
      if (type === 'sudoku') items.push(generateSudoku(level, seed, Number(settings.sudokuSize) || 9));
      else if (type === 'numbersearch') items.push(generateNumberSearch({ size: settings.gridSize, level, seed }));
      else if (type === 'maze') items.push(generateMaze({ level, seed }));
      else throw new Error(`Unknown puzzle type "${type}"`);
    }
  }
  const verify = { sudoku: verifySudoku, wordsearch: verifyWordSearch, numbersearch: verifyWordSearch, scramble: verifyScramble, maze: verifyMaze }[type];
  let verified = 0;
  items.forEach((item, i) => {
    item.number = i + 1;
    const err = verify(item);
    if (err) problems.push(`Puzzle ${i + 1}: ${err}`);
    else verified++;
  });
  return { items, verified, problems };
}

// ---------------------------------------------------------------- drawing

function drawSudoku(ops, x, y, size, item, answer, fonts) {
  const n = item.size || 9, br = item.boxRows || 3, bc = item.boxCols || 3;
  const cell = size / n;
  const fontSize = cell * (answer ? 0.58 : 0.55);
  const cap = (fonts.bold.capHeight / 1000) * fontSize;
  const thin = answer ? 0.35 : 0.6;
  const thick = answer ? 1.1 : 2;
  for (let k = 1; k < n; k++) {
    const x1 = x + k * cell, y1 = y + k * cell;
    ops.push({ op: 'line', x1, y1: y, x2: x1, y2: y + size, ...(k % bc ? { w: thin, gray: 0.35 } : { w: thick }) });
    ops.push({ op: 'line', x1: x, y1, x2: x + size, y2: y1, ...(k % br ? { w: thin, gray: 0.35 } : { w: thick }) });
  }
  ops.push({ op: 'rect', x, y, w: size, h: size, stroke: thick });
  for (let i = 0; i < n * n; i++) {
    const given = item.puzzle[i];
    const v = answer ? item.solution[i] : given;
    if (!v) continue;
    const cx = x + (i % n + 0.5) * cell, cy = y + (Math.floor(i / n) + 0.5) * cell;
    ops.push({
      op: 'text', cell: true, x: cx, y: cy + cap / 2, size: fontSize, align: 'center', text: sudokuSymbol(v),
      font: given ? 'bold' : 'regular', gray: answer && !given ? 0.3 : 0,
    });
  }
}

function drawWordGrid(ops, x, y, size, item, answer, fonts) {
  const n = item.size;
  const cell = size / n;
  const fontSize = cell * 0.62;
  const cap = (fonts.regular.capHeight / 1000) * fontSize;
  if (answer) {
    for (const p of item.placements) {
      const x1 = x + (p.c + 0.5) * cell, y1 = y + (p.r + 0.5) * cell;
      const x2 = x + (p.c + p.dc * (p.len - 1) + 0.5) * cell, y2 = y + (p.r + p.dr * (p.len - 1) + 0.5) * cell;
      ops.push({ op: 'line', x1, y1, x2, y2, w: cell * 0.74, gray: 0.82, cap: 'round' });
    }
  }
  ops.push({ op: 'rect', x: x - cell * 0.25, y: y - cell * 0.25, w: size + cell * 0.5, h: size + cell * 0.5, stroke: answer ? 0.6 : 1.2 });
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      ops.push({
        op: 'text', cell: true, x: x + (c + 0.5) * cell, y: y + (r + 0.5) * cell + cap / 2,
        size: fontSize, align: 'center', text: item.grid[r][c], font: answer ? 'regular' : 'regular',
      });
    }
  }
}

function drawMaze(ops, x, y, w, h, item, answer, fonts, labelSize) {
  const { cols, rows, walls } = item;
  const cell = Math.min(w / cols, (h - 2 * labelSize * 1.6) / rows);
  const mw = cell * cols, mh = cell * rows;
  const ox = x + (w - mw) / 2, oy = y + (h - mh) / 2;
  const lw = Math.max(0.7, Math.min(2.2, cell * (answer ? 0.06 : 0.09)));
  if (answer && item.path) {
    const pts = item.path.map(([r, c]) => [ox + (c + 0.5) * cell, oy + (r + 0.5) * cell]);
    pts.unshift([ox + 0.5 * cell, oy - cell * 0.4]);
    pts.push([ox + (cols - 0.5) * cell, oy + mh + cell * 0.4]);
    ops.push({ op: 'polyline', points: pts, w: Math.max(1, cell * 0.32), gray: 0.65 });
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = walls[r][c];
      const x0 = ox + c * cell, y0 = oy + r * cell;
      if (v & N) ops.push({ op: 'line', x1: x0, y1: y0, x2: x0 + cell, y2: y0, w: lw, cap: 'round' });
      if (v & W) ops.push({ op: 'line', x1: x0, y1: y0, x2: x0, y2: y0 + cell, w: lw, cap: 'round' });
      if (r === rows - 1 && v & S) ops.push({ op: 'line', x1: x0, y1: y0 + cell, x2: x0 + cell, y2: y0 + cell, w: lw, cap: 'round' });
      if (c === cols - 1 && v & E) ops.push({ op: 'line', x1: x0 + cell, y1: y0, x2: x0 + cell, y2: y0 + cell, w: lw, cap: 'round' });
    }
  }
  if (!answer) {
    ops.push({ op: 'text', x: ox + 0.5 * cell, y: oy - labelSize * 0.6, size: labelSize, align: 'center', text: 'START', font: 'bold' });
    ops.push({ op: 'text', x: ox + (cols - 0.5) * cell, y: oy + mh + labelSize * 1.3, size: labelSize, align: 'center', text: 'FINISH', font: 'bold' });
  }
}

// ---------------------------------------------------------------- layout

const SUDOKU_HOW_TO = {
  6: [
    'Fill every empty square with a number from 1 to 6.',
    'Each row, each column and each of the six 2 x 3 boxes must contain every number from 1 to 6 exactly once.',
  ],
  9: [
    'Fill every empty square with a number from 1 to 9.',
    'Each row, each column and each of the nine 3 x 3 boxes must contain every number from 1 to 9 exactly once.',
  ],
  16: [
    'Fill every empty square with one of the 16 symbols: the numbers 1 to 9 and the letters A to G.',
    'Each row, each column and each of the sixteen 4 x 4 boxes must contain every symbol exactly once.',
  ],
};

const HOW_TO = {
  sudoku: (s) => [
    ...SUDOKU_HOW_TO[Number(s.sudokuSize) || 9],
    'Every puzzle in this book has exactly one solution. Solutions are at the back of the book.',
  ],
  numbersearch: [
    'Find every number from the list hidden in the grid of digits, and circle it.',
    'The numbers are in straight lines. How they run depends on the level of the puzzle:',
    ...Object.values(WORDSEARCH_LEVELS).map((l) => `${l.label}: ${l.note.replace(/Words/g, 'Numbers')}`),
    'Each number appears exactly once. Solutions are at the back of the book.',
  ],
  scramble: [
    'The letters of each word have been mixed up. Work out the word and write it on the line.',
    'All the words on a page belong to one theme.',
    ...Object.values(SCRAMBLE_LEVELS).map((l) => `${l.label}: ${l.note}`),
    'Solutions are at the back of the book.',
  ],
  wordsearch: [
    'Find every word from the list hidden in the grid of letters, and circle it.',
    'The words are in straight lines. How they run depends on the level of the puzzle:',
    ...Object.values(WORDSEARCH_LEVELS).map((l) => `${l.label}: ${l.note}`),
    'Each word appears exactly once. Solutions are at the back of the book.',
  ],
  maze: [
    'Start at the top, where it says START, and find the path to FINISH at the bottom.',
    'Draw your path with a pencil. You cannot cross any lines.',
    'There is exactly one way through each maze. Solutions are at the back of the book.',
  ],
};

/**
 * Lays out the whole book. Returns pages (lists of drawing operations), the
 * page size in points and a report of the KDP checks.
 */
export function layoutBook(input, fonts, made = null) {
  const settings = { ...defaultSettings(), ...input };
  const [tw, th] = TRIMS[settings.trim] || [];
  if (!tw) throw new Error(`Unknown trim size "${settings.trim}"`);
  const patterns = ['lined', 'dots', 'graph', 'blank', ...Object.keys(TEMPLATES)];
  if (settings.kind === 'notebook' && !patterns.includes(settings.pattern)) {
    throw new Error(`Unknown page pattern "${settings.pattern}". Use one of: ${patterns.join(', ')}`);
  }
  const size = { width: tw * IN, height: th * IN };
  const scale = settings.largePrint ? 1.35 : 1;
  const generated = settings.kind === 'puzzles' ? (made || makePuzzles(settings)) : { items: [], verified: 0, problems: [] };

  // The gutter depends on the final page count, and the page count can
  // depend on the gutter, so lay out until the two agree.
  let estimate = 24;
  let result = null;
  for (let pass = 0; pass < 4; pass++) {
    result = buildPages(settings, size, scale, generated, fonts, estimate);
    if (kdpGutter(result.pages.length) === kdpGutter(estimate)) break;
    estimate = result.pages.length;
  }
  return { ...result, size, settings, generated };
}

function buildPages(settings, size, scale, generated, fonts, pageEstimate) {
  const gutter = kdpGutter(Math.max(pageEstimate, KDP_MIN_PAGES)) ?? 0.875;
  const inside = (gutter + 0.125) * IN;
  const outside = 0.5 * IN, top = 0.55 * IN, bottom = 0.65 * IN;
  const pages = [];
  const newPage = (kind, numbered = true) => {
    const index = pages.length;
    const right = index % 2 === 0; // page 1 is a right-hand page
    const left = right ? inside : outside;
    const box = { x: left, y: top, w: size.width - inside - outside, h: size.height - top - bottom };
    const page = { kind, ops: [], box, numbered };
    pages.push(page);
    return page;
  };
  const R = fonts.regular, B = fonts.bold;

  // Title page
  {
    const p = newPage('title', false);
    const { box } = p;
    const tSize = Math.min(40, box.w / 9) * (settings.largePrint ? 1.1 : 1);
    const titleLines = wrap(settings.title || 'Untitled', box.w, tSize, B);
    const subLines = settings.subtitle ? wrap(settings.subtitle, box.w, tSize * 0.45, R) : [];
    const blockH = titleLines.length * tSize * 1.15 + subLines.length * tSize * 0.6 + (settings.author ? tSize * 1.6 : 0);
    let yy = box.y + box.h * 0.38 - blockH / 2;
    for (const line of titleLines) { yy += tSize * 1.15; p.ops.push({ op: 'text', x: box.x + box.w / 2, y: yy, size: tSize, align: 'center', font: 'bold', text: line }); }
    yy += tSize * 0.3;
    for (const line of subLines) { yy += tSize * 0.6; p.ops.push({ op: 'text', x: box.x + box.w / 2, y: yy, size: tSize * 0.45, align: 'center', text: line }); }
    if (settings.author) p.ops.push({ op: 'text', x: box.x + box.w / 2, y: box.y + box.h * 0.85, size: tSize * 0.45, align: 'center', text: settings.author });
  }

  if (settings.kind === 'notebook') {
    const template = TEMPLATES[settings.pattern] ? settings.pattern : null;
    for (let i = 0; i < settings.pages; i++) {
      const p = newPage('pattern', settings.pageNumbers);
      if (template) drawTemplate(template, p, scale, fonts);
      else drawPattern(p, settings, scale, fonts);
    }
  } else {
    const { items } = generated;
    const type = settings.type;
    const headSize = 15 * scale;

    if (settings.howTo) {
      const p = newPage('howto');
      const { box } = p;
      p.ops.push({ op: 'text', x: box.x + box.w / 2, y: box.y + headSize * 2, size: headSize * 1.5, align: 'center', font: 'bold', text: 'How to Play' });
      let yy = box.y + headSize * 4.2;
      const bodySize = 12 * scale;
      const how = typeof HOW_TO[type] === 'function' ? HOW_TO[type](settings) : HOW_TO[type];
      const paras = how.map((t) => (settings.solutions ? t : t.replace(/\s*Solutions are at the back of the book\.$/, ''))).filter(Boolean);
      for (const para of paras) {
        for (const line of wrap(para, box.w * 0.9, bodySize, R)) {
          p.ops.push({ op: 'text', x: box.x + box.w * 0.05, y: yy, size: bodySize, text: line });
          yy += bodySize * 1.45;
        }
        yy += bodySize * 0.7;
      }
    }

    const big16 = type === 'sudoku' && Number(settings.sudokuSize) === 16;
    const twoAllowed = (type === 'sudoku' && !big16) || type === 'maze';
    const perPage = twoAllowed ? Math.max(1, Math.min(2, settings.perPage || 1)) : 1;
    const searchLike = type === 'wordsearch' || type === 'numbersearch';
    for (let i = 0; i < items.length; i += perPage) {
      const p = newPage('puzzle');
      const { box } = p;
      const group = items.slice(i, i + perPage);
      const slotH = box.h / group.length;
      group.forEach((item, k) => {
        const sy = box.y + k * slotH;
        const label = `Puzzle ${item.number}  ·  ${item.label}`;
        if (searchLike) {
          drawWordSearchPage(p.ops, box, item, fonts, scale, label);
        } else if (type === 'scramble') {
          drawScramblePage(p.ops, box, item, fonts, scale, label);
        } else {
          const header = headSize * 2.2;
          p.ops.push({ op: 'text', x: box.x + box.w / 2, y: sy + headSize * 1.2, size: headSize, align: 'center', font: 'bold', text: label });
          const availH = slotH - header - (group.length > 1 ? 0.15 * IN : 0);
          if (type === 'sudoku') {
            const s = Math.min(box.w, availH);
            drawSudoku(p.ops, box.x + (box.w - s) / 2, sy + header + (availH - s) / 2, s, item, false, fonts);
          } else {
            drawMaze(p.ops, box.x, sy + header, box.w, availH, item, false, fonts, 10 * scale);
          }
        }
      });
    }

    if (settings.solutions && items.length && type === 'scramble') {
      drawScrambleAnswers(items, newPage, fonts, scale);
    } else if (settings.solutions && items.length) {
      const big = size.width >= 8 * IN;
      // 16x16 answer grids need room: 4 per page on big trims, 1 on small ones.
      const cols = searchLike || big16 ? (big ? 2 : 1) : 2;
      const rowsPer = big16 ? (big ? 2 : 1) : searchLike ? 2 : (big ? 3 : 2);
      const per = cols * rowsPer;
      for (let i = 0; i < items.length; i += per) {
        const p = newPage('solutions');
        const { box } = p;
        const hs = 14 * scale;
        p.ops.push({ op: 'text', x: box.x + box.w / 2, y: box.y + hs, size: hs, align: 'center', font: 'bold', text: 'Solutions' });
        const areaY = box.y + hs * 2;
        const areaH = box.h - hs * 2;
        const cw = box.w / cols, ch = areaH / rowsPer;
        items.slice(i, i + per).forEach((item, k) => {
          const cx = box.x + (k % cols) * cw, cy = areaY + Math.floor(k / cols) * ch;
          const ls = 9 * scale;
          const lab = type === 'wordsearch' ? `${item.number}. ${item.title}` : `Puzzle ${item.number}`;
          p.ops.push({ op: 'text', x: cx + cw / 2, y: cy + ls * 1.3, size: ls, align: 'center', font: 'bold', text: lab });
          const pad = 0.12 * IN;
          const s = Math.min(cw - 2 * pad, ch - ls * 2 - pad);
          const gx = cx + (cw - s) / 2, gy = cy + ls * 2;
          if (type === 'sudoku') drawSudoku(p.ops, gx, gy, s, item, true, fonts);
          else if (searchLike) drawWordGrid(p.ops, gx + s * 0.03, gy + s * 0.03, s * 0.94, item, true, fonts);
          else drawMaze(p.ops, cx + pad, gy, cw - 2 * pad, ch - ls * 2 - pad, item, true, fonts, 0);
        });
      }
    }
  }

  // Pad to KDP's minimum and to an even count with lined "Notes" pages.
  while (pages.length < KDP_MIN_PAGES || pages.length % 2) {
    const p = newPage('notes', settings.pageNumbers);
    p.ops.push({ op: 'text', x: p.box.x, y: p.box.y + 16 * scale, size: 16 * scale, font: 'bold', text: 'Notes' });
    drawPattern(p, { pattern: 'lined', spacing: 'wide', dateLine: false }, scale, fonts, 0.5 * IN);
  }

  if (settings.pageNumbers) {
    pages.forEach((p, i) => {
      if (!p.numbered) return;
      p.ops.push({ op: 'text', x: size.width / 2, y: size.height - 0.35 * IN, size: 9 * Math.min(scale, 1.2), align: 'center', text: String(i + 1) });
    });
  }

  return { pages, margins: { gutter, inside: inside / IN, outside: outside / IN, top: top / IN, bottom: bottom / IN } };
}

function drawWordSearchPage(ops, box, item, fonts, scale, label) {
  const R = fonts.regular;
  const headSize = 18 * scale;
  ops.push({ op: 'text', x: box.x + box.w / 2, y: box.y + headSize, size: headSize, align: 'center', font: 'bold', text: item.title });
  ops.push({ op: 'text', x: box.x + box.w / 2, y: box.y + headSize * 2.1, size: 10 * scale, align: 'center', text: label });
  const gridTop = box.y + headSize * 2.9;
  const listMin = box.h * 0.22;
  const s = Math.min(box.w * 0.96, box.h - (gridTop - box.y) - listMin);
  drawWordGrid(ops, box.x + (box.w - s) / 2, gridTop + (s / item.size) * 0.25, s, item, false, fonts);
  // Word list in columns below the grid; shrink the type until it fits.
  const listTop = gridTop + s + s / item.size * 0.9;
  const listH = box.y + box.h - listTop;
  const words = item.charset === 'digits'
    ? item.words.slice().sort((a, b) => a.length - b.length || a.localeCompare(b))
    : item.words.slice().sort((a, b) => a.localeCompare(b));
  for (let fs = 12 * scale; fs >= 7; fs -= 0.5) {
    const colW = Math.max(...words.map((w) => R.measure(w.toUpperCase(), fs))) + fs * 1.5;
    const cols = Math.max(1, Math.min(4, Math.floor(box.w / colW)));
    const rows = Math.ceil(words.length / cols);
    if (rows * fs * 1.5 > listH && fs > 7) continue;
    const totalW = cols * colW;
    const x0 = box.x + (box.w - totalW) / 2;
    words.forEach((w, i) => {
      const c = Math.floor(i / rows), r = i % rows;
      ops.push({ op: 'text', x: x0 + c * colW, y: listTop + (r + 0.8) * fs * 1.5, size: fs, text: w.toUpperCase() });
    });
    break;
  }
}

function drawScramblePage(ops, box, item, fonts, scale, label) {
  const B = fonts.bold;
  const headSize = 18 * scale;
  const hidden = item.level === 'hard';
  ops.push({ op: 'text', x: box.x + box.w / 2, y: box.y + headSize, size: headSize, align: 'center', font: 'bold', text: hidden ? 'Mystery Theme' : item.title });
  ops.push({ op: 'text', x: box.x + box.w / 2, y: box.y + headSize * 2.1, size: 10 * scale, align: 'center', text: label });
  const top = box.y + headSize * 3.2;
  const avail = box.y + box.h - top;
  const n = item.entries.length;
  const spaced = (w) => [...w].join(' ').replace(/   /g, '     ');
  // Use one or two columns, whichever lets the type be bigger.
  const numW = (f) => B.measure(`${n}.  `, f);
  const widest = (f) => Math.max(...item.entries.map((e) => B.measure(spaced(e.scrambled), f)));
  const fit = (cols) => {
    const rowH = avail / Math.ceil(n / cols);
    let fs = Math.min(15 * scale, rowH * 0.42);
    while (fs > 7 && numW(fs) + widest(fs) > (box.w / cols) * 0.56) fs -= 0.25;
    return fs;
  };
  const cols = fit(2) > fit(1) + 0.5 ? 2 : 1;
  const fs = fit(cols);
  const rows = Math.ceil(n / cols);
  const rowH = avail / rows;
  const colW = box.w / cols;
  item.entries.forEach((e, i) => {
    const c = Math.floor(i / rows), r = i % rows;
    const x0 = box.x + c * colW;
    const yy = top + (r + 0.62) * rowH;
    ops.push({ op: 'text', x: x0, y: yy, size: fs, font: 'bold', text: `${i + 1}.` });
    ops.push({ op: 'text', cell: true, x: x0 + numW(fs), y: yy, size: fs, font: 'bold', text: spaced(e.scrambled) });
    const lx = x0 + colW * 0.6;
    const rx = x0 + colW - (cols === 2 && c === 0 ? fs : 0);
    ops.push({ op: 'line', x1: lx, y1: yy + 2, x2: rx, y2: yy + 2, w: 0.6, gray: 0.45 });
    if (item.level === 'easy') {
      ops.push({ op: 'text', x: lx, y: yy - fs * 0.15, size: Math.max(7, fs * 0.8), font: 'regular', gray: 0.35, text: e.first });
    }
  });
}

function drawScrambleAnswers(items, newPage, fonts, scale) {
  const R = fonts.regular;
  let p = null, y = 0;
  const hs = 14 * scale, ls = 10 * scale, body = 9.5 * scale;
  const start = () => {
    p = newPage('solutions');
    p.ops.push({ op: 'text', x: p.box.x + p.box.w / 2, y: p.box.y + hs, size: hs, align: 'center', font: 'bold', text: 'Solutions' });
    y = p.box.y + hs * 2.4;
  };
  start();
  for (const item of items) {
    const text = item.entries.map((e, i) => `${i + 1}. ${e.answer}`).join('  ·  ');
    const lines = wrap(text, p.box.w, body, R);
    const need = ls * 1.6 + lines.length * body * 1.45 + body;
    if (y + need > p.box.y + p.box.h) start();
    p.ops.push({ op: 'text', x: p.box.x, y: y + ls, size: ls, font: 'bold', text: `Puzzle ${item.number}: ${item.title}` });
    y += ls * 1.6;
    for (const line of lines) { y += body * 1.45; p.ops.push({ op: 'text', x: p.box.x, y, size: body, text: line }); }
    y += body * 1.2;
  }
}

function drawPattern(page, settings, scale, fonts, offsetTop = 0) {
  const { box, ops } = page;
  let top = box.y + offsetTop;
  if (settings.dateLine) {
    const ds = 11 * scale;
    ops.push({ op: 'text', x: box.x, y: top + ds, size: ds, text: 'Date:' });
    ops.push({ op: 'line', x1: box.x + fonts.regular.measure('Date: ', ds), y1: top + ds + 2, x2: box.x + box.w * 0.55, y2: top + ds + 2, w: 0.5, gray: 0.4 });
    top += ds * 2.4;
  }
  const h = box.y + box.h - top;
  if (settings.pattern === 'lined') {
    const sp = { wide: 0.34375, college: 0.28125, narrow: 0.25 }[settings.spacing] * IN || 0.34375 * IN;
    for (let yy = top + sp; yy <= top + h + 0.01; yy += sp) {
      ops.push({ op: 'line', x1: box.x, y1: yy, x2: box.x + box.w, y2: yy, w: 0.5, gray: 0.55 });
    }
  } else if (settings.pattern === 'dots' || settings.pattern === 'graph') {
    const sp = 0.25 * IN;
    const cols = Math.floor(box.w / sp), rows = Math.floor(h / sp);
    const x0 = box.x + (box.w - cols * sp) / 2, y0 = top + (h - rows * sp) / 2;
    if (settings.pattern === 'dots') {
      const points = [];
      for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) points.push([x0 + c * sp, y0 + r * sp]);
      ops.push({ op: 'dots', points, d: 1.5, gray: 0.45 });
    } else {
      for (let c = 0; c <= cols; c++) ops.push({ op: 'line', x1: x0 + c * sp, y1: y0, x2: x0 + c * sp, y2: y0 + rows * sp, w: 0.35, gray: 0.6 });
      for (let r = 0; r <= rows; r++) ops.push({ op: 'line', x1: x0, y1: y0 + r * sp, x2: x0 + cols * sp, y2: y0 + r * sp, w: 0.35, gray: 0.6 });
    }
  }
}

/** The KDP checks shown to the user next to the download button. */
export function kdpReport(book) {
  const { pages, margins, settings, generated, size } = book;
  const count = pages.length;
  const needGutter = kdpGutter(count);
  const maxPages = kdpMaxPages(settings.trim);
  let minFont = Infinity;
  let outOfBounds = 0;
  pages.forEach((p) => {
    for (const op of p.ops) {
      if (op.op === 'text') minFont = Math.min(minFont, op.size);
      const many = op.op === 'polyline' || op.op === 'dots';
      const xs = op.op === 'line' ? [op.x1, op.x2] : op.op === 'rect' ? [op.x, op.x + op.w] : op.op === 'circle' ? [op.cx] : many ? op.points.map((q) => q[0]) : [op.x];
      const ys = op.op === 'line' ? [op.y1, op.y2] : op.op === 'rect' ? [op.y, op.y + op.h] : op.op === 'circle' ? [op.cy] : many ? op.points.map((q) => q[1]) : [op.y];
      const lim = KDP_MIN_OUTSIDE * IN;
      if (xs.some((v) => v < lim || v > size.width - lim) || ys.some((v) => v < lim || v > size.height - lim)) outOfBounds++;
    }
  });
  const checks = [
    { ok: count >= KDP_MIN_PAGES && count <= maxPages, text: `${count} pages (KDP allows ${KDP_MIN_PAGES} to ${maxPages} for this trim on white paper)` },
    { ok: count % 2 === 0, text: 'Even page count' },
    { ok: needGutter !== null && margins.inside >= needGutter, text: `Inside margin ${margins.inside.toFixed(3)} in (KDP minimum for ${count} pages: ${needGutter ?? 'n/a'} in)` },
    { ok: Math.min(margins.outside, margins.top, margins.bottom) >= KDP_MIN_OUTSIDE, text: `Outside, top and bottom margins at least ${KDP_MIN_OUTSIDE} in` },
    { ok: outOfBounds === 0, text: outOfBounds ? `${outOfBounds} items sit too close to the page edge` : 'Nothing printed within 0.25 in of the trim edge' },
    { ok: minFont >= KDP_MIN_FONT, text: `Smallest text ${Number.isFinite(minFont) ? minFont.toFixed(1) : '-'} pt (KDP minimum ${KDP_MIN_FONT} pt)` },
    { ok: true, text: 'Fonts fully embedded (Fira Sans, SIL Open Font License)' },
    { ok: true, text: `No bleed: page size equals trim size ${settings.trim.replace('x', ' x ')} in` },
  ];
  if (settings.kind === 'puzzles') {
    const n = generated.items.length;
    checks.push({ ok: generated.verified === n && n > 0, text: `${generated.verified} of ${n} puzzles independently checked (single solution, answer key matches)` });
  }
  const notes = [...(generated.problems || [])];
  if (settings.kind === 'puzzles' && settings.largePrint && settings.type !== 'maze') {
    let cellText = Infinity;
    pages.forEach((p) => {
      if (p.kind !== 'puzzle') return;
      for (const op of p.ops) if (op.cell) cellText = Math.min(cellText, op.size);
    });
    if (cellText < 14) {
      const what = { sudoku: 'numbers', numbersearch: 'digits', scramble: 'scrambled letters' }[settings.type] || 'letters';
      const fix = { sudoku: 'one puzzle per page or a bigger trim size', scramble: 'a bigger trim size or shorter word lists' }[settings.type] || 'a smaller grid or a bigger trim size';
      notes.push(`Large print: the ${what}${settings.type === 'scramble' ? '' : ' in the grid'} are ${cellText.toFixed(1)} pt. Large-print books usually use 14 pt or more, so choose ${fix}.`);
    }
  }
  return { ok: checks.every((c) => c.ok), checks, problems: notes, pages: count };
}
