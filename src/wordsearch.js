// Word search: every listed word is hidden exactly once, and the filler
// letters are checked so that no word appears a second time by accident.

import { makeRng } from './rng.js';

const ALL_DIRS = [
  [0, 1], [1, 0], [1, 1], [-1, 1], // right, down, down-right, up-right
  [0, -1], [-1, 0], [-1, -1], [1, -1], // and their reverses
];

export const WORDSEARCH_LEVELS = {
  easy: { label: 'Easy', dirs: ALL_DIRS.slice(0, 2), note: 'Words run left to right or top to bottom.' },
  medium: { label: 'Medium', dirs: ALL_DIRS.slice(0, 4), note: 'Words run across, down or diagonally, never backwards.' },
  hard: { label: 'Hard', dirs: ALL_DIRS, note: 'Words run in all eight directions, including backwards.' },
};

/** Letters used in the grid for a word: A-Z only, accents removed. */
export function gridForm(word) {
  return String(word)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
}

/** Digits used in the grid for a number search entry. */
export function digitForm(entry) {
  return String(entry).replace(/[^0-9]/g, '');
}

const formFor = (charset) => (charset === 'digits' ? digitForm : gridForm);

/**
 * Checks a word list before any grid is made. Returns a list of problems in
 * plain words; an empty list means the words can be used.
 */
export function checkWordList(words, size, level = 'medium', charset = 'letters') {
  const problems = [];
  const seen = new Map();
  const clean = [];
  const digits = charset === 'digits';
  const form = formFor(charset);
  const unit = digits ? 'digits' : 'letters';
  for (const w of words) {
    const g = form(w);
    if (!String(w).trim()) continue;
    if (g.length < 2) { problems.push(`"${w}" is too short (it needs at least 2 ${digits ? 'digits' : 'letters A-Z'}).`); continue; }
    if (!digits && /[^A-Za-z\s'\-.À-ſ]/.test(String(w))) problems.push(`"${w}" has characters other than letters; only A-Z go in the grid.`);
    if (digits && /[^0-9\s]/.test(String(w))) problems.push(`"${w}" has characters other than digits; only 0-9 go in the grid.`);
    if (g.length > size) { problems.push(`"${w}" has ${g.length} ${unit} but the grid is only ${size} wide.`); continue; }
    if (seen.has(g)) { problems.push(`"${w}" is listed twice.`); continue; }
    seen.set(g, w);
    clean.push(g);
  }
  for (const a of clean) {
    for (const b of clean) {
      if (a === b) continue;
      const rev = [...a].reverse().join('');
      // Reversed copies count too: a solver may spot them in any direction.
      if (b.includes(a) || b.includes(rev)) {
        problems.push(`"${seen.get(a)}" is hidden inside "${seen.get(b)}", so it would appear twice. Remove one of them.`);
      }
    }
  }
  return problems;
}

/** Every place a word occurs, in any of the eight directions. */
export function findWord(grid, word) {
  const n = grid.length, m = grid[0].length;
  const hits = new Set();
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < m; c++) {
      if (grid[r][c] !== word[0]) continue;
      for (const [dr, dc] of ALL_DIRS) {
        let k = 0, rr = r, cc = c;
        while (k < word.length && rr >= 0 && rr < n && cc >= 0 && cc < m && grid[rr][cc] === word[k]) {
          k++; rr += dr; cc += dc;
        }
        if (k === word.length) {
          const cells = [];
          for (let t = 0; t < word.length; t++) cells.push((r + dr * t) * m + (c + dc * t));
          hits.add(cells.slice().sort((x, y) => x - y).join(','));
        }
      }
    }
  }
  return hits.size; // a palindrome read both ways counts once
}

function tryPlace(rng, size, words, dirs) {
  const cells = [...Array(size)].map(() => new Array(size).fill(''));
  const placements = [];
  const order = words.slice().sort((a, b) => b.length - a.length);
  for (const w of order) {
    let placed = false;
    for (let t = 0; t < 400 && !placed; t++) {
      const [dr, dc] = rng.pick(dirs);
      const r = rng.int(size), c = rng.int(size);
      const er = r + dr * (w.length - 1), ec = c + dc * (w.length - 1);
      if (er < 0 || er >= size || ec < 0 || ec >= size) continue;
      let ok = true;
      for (let k = 0; k < w.length && ok; k++) {
        const v = cells[r + dr * k][c + dc * k];
        if (v && v !== w[k]) ok = false;
      }
      if (!ok) continue;
      for (let k = 0; k < w.length; k++) cells[r + dr * k][c + dc * k] = w[k];
      placements.push({ word: w, r, c, dr, dc, len: w.length });
      placed = true;
    }
    if (!placed) return null;
  }
  return { cells, placements };
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';

/**
 * Makes one puzzle from a theme title and a list of words.
 * size: grid width and height (8 to 25).
 */
export function generateWordSearch({ title = '', words, size = 15, level = 'medium', seed = 1, charset = 'letters' }) {
  const spec = WORDSEARCH_LEVELS[level];
  if (!spec) throw new Error(`Unknown word search level "${level}"`);
  const problems = checkWordList(words, size, level, charset);
  if (problems.length) throw new Error(problems.join(' '));
  const display = words.map((w) => String(w).trim()).filter(Boolean);
  const grid = display.map(formFor(charset));
  const filler = charset === 'digits' ? DIGITS : LETTERS;
  for (let attempt = 0; attempt < 300; attempt++) {
    const rng = makeRng(`${seed}:words:${title}:${level}:${attempt}`);
    const placed = tryPlace(rng, size, grid, spec.dirs);
    if (!placed) continue;
    for (let fill = 0; fill < 20; fill++) {
      const rows = placed.cells.map((row) => row.map((v) => v || filler[rng.int(filler.length)]).join(''));
      if (grid.every((w) => findWord(rows, w) === 1)) {
        return {
          type: charset === 'digits' ? 'numbersearch' : 'wordsearch', charset, level, label: spec.label, title, size,
          grid: rows, words: display, placements: placed.placements,
        };
      }
    }
  }
  throw new Error(`Could not fit these ${display.length} ${charset === 'digits' ? 'numbers' : 'words'} into a ${size} x ${size} grid. Use a bigger grid or fewer ${charset === 'digits' ? 'numbers' : 'words'}.`);
}

/**
 * Number search: the list is made here. Numbers have 4 to 8 digits (never
 * more than the grid width), no leading zero, and none hides inside another.
 */
export function generateNumberSearch({ size = 15, level = 'medium', seed = 1, count }) {
  const howMany = count || Math.max(8, Math.min(20, Math.round(size * 1.2)));
  const rng = makeRng(`${seed}:numbers:${level}`);
  const maxLen = Math.min(8, size);
  const minLen = Math.min(4, maxLen);
  const list = [];
  for (let guard = 0; list.length < howMany && guard < 5000; guard++) {
    const len = minLen + rng.int(maxLen - minLen + 1);
    let n = String(1 + rng.int(9));
    while (n.length < len) n += String(rng.int(10));
    if (checkWordList([...list, n], size, level, 'digits').length === 0) list.push(n);
  }
  list.sort((a, b) => a.length - b.length || a.localeCompare(b));
  return generateWordSearch({ title: 'Number Search', words: list, size, level, seed, charset: 'digits' });
}

/** Independent check used by the tests and the book report. */
export function verifyWordSearch(item) {
  const { grid, words, placements, level } = item;
  const dirs = WORDSEARCH_LEVELS[level].dirs.map((d) => d.join(','));
  const form = formFor(item.charset);
  for (const w of words) {
    const g = form(w);
    const n = findWord(grid, g);
    if (n !== 1) return `"${w}" appears ${n} times`;
    const p = placements.find((q) => q.word === g);
    if (!p) return `"${w}" has no answer-key entry`;
    if (!dirs.includes(`${p.dr},${p.dc}`)) return `"${w}" runs in a direction this level does not use`;
    for (let k = 0; k < g.length; k++) {
      if (grid[p.r + p.dr * k][p.c + p.dc * k] !== g[k]) return `answer key for "${w}" is wrong`;
    }
  }
  return null;
}
