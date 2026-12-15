#!/usr/bin/env node
// Command line: node bin/kdp-puzzle.js --config book.json --out book.pdf
// or pass settings as flags, e.g. --type maze --count 50 --trim 6x9

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { createBook, defaultSettings, THEMES, checkWordList, checkScrambleList } from '../src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`KDP Puzzle Studio: print-ready puzzle books and notebooks for Amazon KDP

Usage:
  node bin/kdp-puzzle.js [--config book.json] [--out book.pdf] [--report report.json] [options]

Options (override the config file):
  --kind puzzles|notebook
  --type sudoku|wordsearch|numbersearch|scramble|maze
  --sudoku-size 6|9|16         (6x6 for children, 16x16 uses 1-9 and A-G)
  --title "..." --subtitle "..." --author "..."
  --trim 5x8|5.5x8.5|6x9|7x10|8x10|8.5x8.5|8.5x11
  --count N  --level easy|medium|hard|progressive  --per-page 1|2
  --large-print  --grid-size N  --words words.json  --no-solutions  --no-how-to
  --pattern lined|dots|graph|blank|reading-log|recipe|gratitude|habit
  --spacing wide|college|narrow  --pages N  --date-line
  --seed TEXT   (same seed = same book)

words.json for word searches and word scrambles:
  [{ "title": "Fruits", "words": ["Apple", "Mango"] }, ...]
Built-in lists: ${THEMES.length} themes are used when --words is not given.

Exit code: 0 = book made and every KDP check passed, 1 = book made but a check
failed (see the FAIL lines), 2 = nothing made (bad settings or word lists).`);
  process.exit(0);
}

const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const has = (name) => args.includes(`--${name}`);

let settings = defaultSettings();
if (flag('config')) settings = { ...settings, ...JSON.parse(readFileSync(flag('config'), 'utf8')) };
const map = { kind: 'kind', type: 'type', title: 'title', subtitle: 'subtitle', author: 'author', trim: 'trim', level: 'level', seed: 'seed', pattern: 'pattern', spacing: 'spacing' };
for (const [f, key] of Object.entries(map)) if (flag(f) !== undefined) settings[key] = flag(f);
for (const [f, key] of [['count', 'count'], ['per-page', 'perPage'], ['grid-size', 'gridSize'], ['pages', 'pages'], ['sudoku-size', 'sudokuSize']]) {
  if (flag(f) !== undefined) settings[key] = Number(flag(f));
}
if (has('large-print')) settings.largePrint = true;
if (has('no-solutions')) settings.solutions = false;
if (has('no-how-to')) settings.howTo = false;
if (has('date-line')) settings.dateLine = true;
if (flag('words')) settings.themes = JSON.parse(readFileSync(flag('words'), 'utf8'));

const fontBytes = {
  regular: readFileSync(join(here, '..', 'fonts', 'FiraSans-Regular.ttf')),
  bold: readFileSync(join(here, '..', 'fonts', 'FiraSans-Bold.ttf')),
};
const out = flag('out') || 'book.pdf';
const started = Date.now();

// Check every word list first, so one message lists all the fixes needed.
if (settings.kind !== 'notebook' && (settings.type === 'wordsearch' || settings.type === 'scramble')) {
  const level = settings.level === 'progressive' ? 'hard' : settings.level;
  const problems = [];
  for (const t of settings.themes || []) {
    const found = settings.type === 'scramble' ? checkScrambleList(t.words || []) : checkWordList(t.words || [], settings.gridSize, level);
    for (const p of found) problems.push(`${t.title || 'Untitled list'}: ${p}`);
  }
  if (problems.length) {
    console.error('Please fix these word lists first:');
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(2);
  }
}

let pdf, report;
try {
  ({ pdf, report } = await createBook(settings, fontBytes, { deflate: async (b) => new Uint8Array(deflateSync(b)) }));
} catch (err) {
  console.error(`Could not make the book: ${err.message}`);
  process.exit(2);
}
writeFileSync(out, pdf);
if (flag('report')) writeFileSync(flag('report'), JSON.stringify(report, null, 2));
console.log(`Wrote ${out}: ${report.pages} pages, ${(pdf.length / 1024).toFixed(0)} KB, ${((Date.now() - started) / 1000).toFixed(1)} s`);
for (const c of report.checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.text}`);
for (const p of report.problems) console.log(`NOTE  ${p}`);
process.exit(report.ok ? 0 : 1);
