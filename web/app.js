import { createBook, THEMES } from '../src/index.js';
import { checkWordList } from '../src/wordsearch.js';
import { checkScrambleList } from '../src/scramble.js';

const $ = (sel) => document.querySelector(sel);
const form = $('#form');
const status = $('#status');
const canvas = $('#canvas');
let fontBytes = null;
let current = null; // { pdf, book, report, fileName }
let pageIndex = 0;

const DEFAULT_TITLES = {
  sudoku: ['Sudoku Puzzle Book', '100 puzzles with solutions'],
  wordsearch: ['Word Search Puzzle Book', 'Themed puzzles with solutions'],
  numbersearch: ['Number Search Puzzle Book', 'Puzzles with solutions'],
  scramble: ['Word Scramble Puzzle Book', 'Themed puzzles with answers'],
  maze: ['Maze Puzzle Book', 'Mazes with solutions'],
  notebook: ['Notebook', ''],
};

async function loadFonts() {
  if (fontBytes) return fontBytes;
  const get = async (name) => new Uint8Array(await (await fetch(`fonts/${name}`)).arrayBuffer());
  fontBytes = { regular: await get('FiraSans-Regular.ttf'), bold: await get('FiraSans-Bold.ttf') };
  return fontBytes;
}

async function deflate(bytes) {
  if (typeof CompressionStream === 'undefined') return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function parseLists(text) {
  const lists = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([^:]+):(.*)$/);
    if (!m) continue;
    const words = m[2].split(/[,;]/).map((w) => w.trim()).filter(Boolean);
    if (words.length) lists.push({ title: m[1].trim(), words });
  }
  return lists;
}

function readSettings() {
  const f = form.elements;
  const what = f.what.value;
  const s = {
    kind: what === 'notebook' ? 'notebook' : 'puzzles',
    type: what === 'notebook' ? 'sudoku' : what,
    title: f.title.value.trim() || 'Untitled',
    subtitle: f.subtitle.value.trim(),
    author: f.author.value.trim(),
    trim: f.trim.value,
    count: Math.max(1, Math.min(500, Number(f.count.value) || 1)),
    level: f.level.value,
    perPage: Number(f.perPage.value),
    sudokuSize: Number(f.sudokuSize.value),
    largePrint: f.largePrint.checked,
    howTo: f.howTo.checked,
    solutions: f.solutions.checked,
    gridSize: Math.max(8, Math.min(25, Number(f.gridSize.value) || 15)),
    pattern: f.pattern.value,
    spacing: f.spacing.value,
    pages: Math.max(22, Math.min(800, Number(f.pages.value) || 120)),
    dateLine: f.dateLine.checked,
    pageNumbers: f.pageNumbers.checked,
    seed: f.seed.value.trim() || 'book',
  };
  if (what === 'wordsearch' || what === 'scramble') {
    const own = parseLists(f.lists.value);
    s.themes = [...own, ...(f.builtIn.checked ? THEMES : [])];
    const problems = [];
    for (const t of s.themes) {
      const found = what === 'scramble' ? checkScrambleList(t.words) : checkWordList(t.words, s.gridSize, s.level === 'progressive' ? 'hard' : s.level);
      for (const p of found) problems.push(`${t.title}: ${p}`);
    }
    if (problems.length) throw new Error(problems.slice(0, 6).join(' '));
    if (!s.themes.length) throw new Error('Add at least one word list, or tick "Use the 30 ready-made themes".');
  }
  return s;
}

function syncVisibility() {
  const what = form.elements.what.value;
  const isNotebook = what === 'notebook';
  document.querySelectorAll('[data-show]').forEach((el) => {
    const key = el.dataset.show;
    let show = true;
    if (key === 'puzzles') show = !isNotebook;
    const pattern = form.elements.pattern.value;
    if (key === 'lists') show = what === 'wordsearch' || what === 'scramble';
    if (key === 'grid') show = what === 'wordsearch' || what === 'numbersearch';
    if (key === 'sudoku') show = what === 'sudoku';
    if (key === 'notebook') show = isNotebook;
    if (key === 'perpage') show = (what === 'sudoku' && form.elements.sudokuSize.value !== '16') || what === 'maze';
    if (key === 'lined') show = pattern === 'lined';
    if (key === 'dateline') show = ['lined', 'dots', 'graph', 'blank'].includes(pattern);
    el.hidden = !show;
  });
}

form.elements.what.addEventListener('change', () => {
  const [t, st] = DEFAULT_TITLES[form.elements.what.value];
  const known = Object.values(DEFAULT_TITLES).map((x) => x[0]);
  if (!form.elements.title.value || known.includes(form.elements.title.value)) form.elements.title.value = t;
  const knownSub = Object.values(DEFAULT_TITLES).map((x) => x[1]);
  if (!form.elements.subtitle.value || knownSub.includes(form.elements.subtitle.value)) form.elements.subtitle.value = st;
  if (['wordsearch', 'scramble'].includes(form.elements.what.value) && Number(form.elements.count.value) > 30) form.elements.count.value = 30;
  syncVisibility();
});
form.elements.pattern.addEventListener('change', syncVisibility);
form.elements.sudokuSize.addEventListener('change', syncVisibility);

function drawPage() {
  if (!current) return;
  const { book } = current;
  const page = book.pages[pageIndex];
  const scale = Math.min(2, (canvas.parentElement.clientWidth - 4) / book.size.width) * (window.devicePixelRatio || 1);
  canvas.width = Math.round(book.size.width * scale);
  canvas.height = Math.round(book.size.height * scale);
  canvas.style.width = `${Math.round(canvas.width / (window.devicePixelRatio || 1))}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, book.size.width, book.size.height);
  const grayCss = (g) => { const v = Math.round((g ?? 0) * 255); return `rgb(${v},${v},${v})`; };
  for (const op of page.ops) {
    ctx.save();
    if (op.op === 'line') {
      ctx.strokeStyle = grayCss(op.gray); ctx.lineWidth = op.w ?? 0.5; ctx.lineCap = op.cap === 'round' ? 'round' : 'butt';
      if (op.dash) ctx.setLineDash(op.dash);
      ctx.beginPath(); ctx.moveTo(op.x1, op.y1); ctx.lineTo(op.x2, op.y2); ctx.stroke();
    } else if (op.op === 'polyline') {
      ctx.strokeStyle = grayCss(op.gray); ctx.lineWidth = op.w ?? 1; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); op.points.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    } else if (op.op === 'rect') {
      if (op.fill !== undefined && op.fill !== null) { ctx.fillStyle = grayCss(op.fill); ctx.fillRect(op.x, op.y, op.w, op.h); }
      if (op.stroke) { ctx.strokeStyle = grayCss(op.gray); ctx.lineWidth = op.stroke; ctx.strokeRect(op.x, op.y, op.w, op.h); }
    } else if (op.op === 'dots') {
      ctx.fillStyle = grayCss(op.gray);
      ctx.beginPath();
      for (const [x, y] of op.points) { ctx.moveTo(x + op.d / 2, y); ctx.arc(x, y, op.d / 2, 0, Math.PI * 2); }
      ctx.fill();
    } else if (op.op === 'circle') {
      ctx.beginPath(); ctx.arc(op.cx, op.cy, op.r, 0, Math.PI * 2);
      if (op.fill !== undefined && op.fill !== null) { ctx.fillStyle = grayCss(op.fill); ctx.fill(); }
      if (op.stroke) { ctx.strokeStyle = grayCss(op.gray); ctx.lineWidth = op.stroke; ctx.stroke(); }
    } else if (op.op === 'text') {
      ctx.fillStyle = grayCss(op.gray);
      ctx.font = `${op.font === 'bold' ? 700 : 400} ${op.size}px 'Fira Sans'`;
      ctx.textAlign = op.align || 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(op.text, op.x, op.y);
    }
    ctx.restore();
  }
  $('#pageLabel').textContent = `Page ${pageIndex + 1} of ${book.pages.length}`;
  $('#prev').disabled = pageIndex === 0;
  $('#next').disabled = pageIndex === book.pages.length - 1;
}

function showReport(report) {
  const checks = $('#checks');
  checks.innerHTML = '';
  for (const c of report.checks) {
    const li = document.createElement('li');
    li.className = c.ok ? 'ok' : 'bad';
    li.textContent = c.text;
    checks.appendChild(li);
  }
  const notes = $('#notes');
  notes.innerHTML = '';
  for (const p of report.problems) {
    const li = document.createElement('li');
    li.textContent = p;
    notes.appendChild(li);
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  status.className = 'status';
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  status.textContent = 'Making and checking every puzzle...';
  await new Promise((r) => setTimeout(r, 30));
  try {
    const settings = readSettings();
    await Promise.all([document.fonts.load("400 12px 'Fira Sans'"), document.fonts.load("700 12px 'Fira Sans'")]);
    const fonts = await loadFonts();
    const started = performance.now();
    const result = await createBook(settings, fonts, { deflate });
    const slug = settings.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'book';
    current = { ...result, fileName: `${slug}-${settings.trim}-interior.pdf` };
    pageIndex = 0;
    $('#empty').hidden = true;
    $('#out').hidden = false;
    drawPage();
    showReport(result.report);
    const secs = ((performance.now() - started) / 1000).toFixed(1);
    status.textContent = `Done in ${secs} s: ${result.report.pages} pages, ${(result.pdf.length / 1024).toFixed(0)} KB.`;
  } catch (err) {
    status.className = 'status error';
    status.textContent = err.message || String(err);
  } finally {
    button.disabled = false;
  }
});

$('#prev').addEventListener('click', () => { if (pageIndex > 0) { pageIndex--; drawPage(); } });
$('#next').addEventListener('click', () => { if (current && pageIndex < current.book.pages.length - 1) { pageIndex++; drawPage(); } });
document.addEventListener('keydown', (e) => {
  if (!current || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (e.key === 'ArrowLeft') $('#prev').click();
  if (e.key === 'ArrowRight') $('#next').click();
});
window.addEventListener('resize', () => drawPage());
$('#download').addEventListener('click', () => {
  if (!current) return;
  const url = URL.createObjectURL(new Blob([current.pdf], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url; a.download = current.fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
});

syncVisibility();
