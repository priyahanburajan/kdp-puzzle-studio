// Sudoku in three sizes: 6x6 for children (boxes of 2 rows x 3 columns),
// classic 9x9, and 16x16 for experts (1-9 then A-G). Every puzzle has a
// single solution and an honest difficulty label.
//
// Grids are arrays of size*size numbers, row by row; 0 means an empty cell.

import { makeRng } from './rng.js';

const BOXES = { 6: [2, 3], 9: [3, 3], 16: [4, 4] };
export const SUDOKU_SIZES = Object.keys(BOXES).map(Number);

const GEO = new Map();

/** Rows, columns, boxes and peers for one grid size, built once. */
function geometry(n) {
  if (GEO.has(n)) return GEO.get(n);
  const box = BOXES[n];
  if (!box) throw new Error(`Sudoku size must be 6, 9 or 16, not ${n}`);
  const [br, bc] = box;
  const N = n * n;
  const ALL = ((1 << (n + 1)) - 1) & ~1; // bits 1..n
  const boxOf = (r, c) => Math.floor(r / br) * (n / bc) + Math.floor(c / bc);
  const units = [];
  for (let r = 0; r < n; r++) units.push([...Array(n)].map((_, c) => r * n + c));
  for (let c = 0; c < n; c++) units.push([...Array(n)].map((_, r) => r * n + c));
  for (let b = 0; b < n; b++) {
    const r0 = Math.floor(b / (n / bc)) * br, c0 = (b % (n / bc)) * bc;
    units.push([...Array(n)].map((_, k) => (r0 + Math.floor(k / bc)) * n + c0 + (k % bc)));
  }
  const peers = [];
  for (let i = 0; i < N; i++) {
    const r = Math.floor(i / n), c = i % n;
    const set = new Set();
    for (let j = 0; j < N; j++) {
      const rj = Math.floor(j / n), cj = j % n;
      if (j !== i && (rj === r || cj === c || boxOf(rj, cj) === boxOf(r, c))) set.add(j);
    }
    peers.push([...set]);
  }
  const g = { n, N, br, bc, ALL, units, peers };
  GEO.set(n, g);
  return g;
}

const sizeOf = (grid) => {
  const n = Math.round(Math.sqrt(grid.length));
  if (n * n !== grid.length || !BOXES[n]) throw new Error('A sudoku grid must have 36, 81 or 256 cells');
  return n;
};

const bitCount = (m) => {
  let c = 0;
  while (m) { m &= m - 1; c++; }
  return c;
};
const lowDigit = (m) => 31 - Math.clz32(m & -m);

function candidates(geo, grid, i) {
  let used = 0;
  for (const p of geo.peers[i]) used |= 1 << grid[p];
  return geo.ALL & ~used;
}

/** True when the filled cells break no sudoku rule. */
export function isConsistent(grid) {
  const geo = geometry(sizeOf(grid));
  for (let i = 0; i < geo.N; i++) {
    const v = grid[i];
    if (v < 0 || v > geo.n || !Number.isInteger(v)) return false;
    if (v === 0) continue;
    for (const p of geo.peers[i]) if (grid[p] === v) return false;
  }
  return true;
}

/**
 * Counts solutions, stopping once `limit` is reached. Each step first fills
 * every forced cell, then branches on the empty cell with the fewest
 * candidates, so even 16x16 grids are checked quickly.
 */
export function countSolutions(grid, limit = 2) {
  const geo = geometry(sizeOf(grid));
  let count = 0;
  let first = null;
  const search = (g) => {
    const r = solveWithSingles(g);
    if (r.stuck) return;
    if (r.solved) {
      if (!isConsistent(r.grid)) return;
      count++;
      if (!first) first = r.grid;
      return;
    }
    const h = r.grid;
    let best = -1, bestMask = 0, bestCount = 99;
    for (let i = 0; i < geo.N; i++) {
      if (h[i]) continue;
      const m = candidates(geo, h, i);
      const c = bitCount(m);
      if (c === 0) return;
      if (c < bestCount) { best = i; bestMask = m; bestCount = c; }
    }
    let m = bestMask;
    while (m && count < limit) {
      const d = lowDigit(m);
      m &= m - 1;
      const next = h.slice();
      next[best] = d;
      search(next);
    }
  };
  if (!isConsistent(grid)) return { count: 0, solution: null };
  search(grid.slice());
  return { count, solution: first };
}

/**
 * Solves with single-candidate techniques only (naked singles and hidden
 * singles). Every step is forced, so when this fills the whole grid the
 * puzzle has exactly one solution.
 */
export function solveWithSingles(grid) {
  const geo = geometry(sizeOf(grid));
  const { N, n, ALL, units, peers } = geo;
  const g = grid.slice();
  const cand = new Int32Array(N);
  for (let i = 0; i < N; i++) if (!g[i]) cand[i] = candidates(geo, g, i);
  let usedHidden = false;
  const place = (i, d) => {
    g[i] = d;
    cand[i] = 0;
    const bit = ~(1 << d);
    for (const p of peers[i]) cand[p] &= bit;
  };
  for (;;) {
    let progress = false;
    for (let i = 0; i < N; i++) {
      if (g[i]) continue;
      const m = cand[i];
      if (m === 0) return { grid: g, solved: false, stuck: true, usedHidden };
      if ((m & (m - 1)) === 0) { place(i, lowDigit(m)); progress = true; }
    }
    if (progress) continue;
    for (const unit of units) {
      let once = 0, twice = 0, placed = 0;
      for (const i of unit) {
        if (g[i]) placed |= 1 << g[i];
        else { twice |= once & cand[i]; once |= cand[i]; }
      }
      if (((once | placed) & ALL) !== ALL) return { grid: g, solved: false, stuck: true, usedHidden };
      let unique = once & ~twice & ~placed;
      while (unique) {
        const d = lowDigit(unique);
        unique &= unique - 1;
        const i = unit.find((k) => !g[k] && (cand[k] >> d) & 1);
        if (i !== undefined) { place(i, d); usedHidden = true; progress = true; }
      }
      if (progress) break;
    }
    if (!progress) break;
  }
  const solved = g.every((v) => v > 0) && n > 0;
  return { grid: g, solved, stuck: false, usedHidden };
}

/** A random complete grid: a valid pattern, shuffled in ways that keep it valid. */
function fullGrid(n, rng) {
  const { br, bc } = geometry(n);
  const shuffledGroups = (groups, size) => rng.shuffle([...Array(groups).keys()])
    .flatMap((gi) => rng.shuffle([...Array(size).keys()]).map((k) => gi * size + k));
  const rows = shuffledGroups(n / br, br); // bands of br rows
  const cols = shuffledGroups(n / bc, bc); // stacks of bc columns
  const digits = rng.shuffle([...Array(n).keys()].map((d) => d + 1));
  const pattern = (r, c) => (bc * (r % br) + Math.floor(r / br) + c) % n;
  const g = new Array(n * n);
  const flip = br === bc && rng.next() < 0.5;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const [rr, cc] = flip ? [cols[c], rows[r]] : [rows[r], cols[c]];
      g[r * n + c] = digits[pattern(rr, cc)];
    }
  }
  return g;
}

/**
 * Levels per size. 9x9 hard puzzles need more than single-candidate logic;
 * 6x6 and 16x16 puzzles can always be finished with singles, and get harder
 * as fewer clues are given.
 */
export const SUDOKU_LEVELS = {
  6: {
    easy: { label: 'Easy', minGivens: 20 },
    medium: { label: 'Medium', minGivens: 15 },
    hard: { label: 'Hard', minGivens: 11 },
  },
  9: {
    easy: { label: 'Easy', minGivens: 36 },
    medium: { label: 'Medium', minGivens: 28 },
    hard: { label: 'Hard', minGivens: 22 },
  },
  16: {
    easy: { label: 'Easy', minGivens: 150 },
    medium: { label: 'Medium', minGivens: 125 },
    hard: { label: 'Hard', minGivens: 100 },
  },
};

/** Rates a puzzle that has exactly one solution. */
export function rateSudoku(puzzle) {
  const n = sizeOf(puzzle);
  const levels = SUDOKU_LEVELS[n];
  const givens = puzzle.filter((v) => v > 0).length;
  const singles = solveWithSingles(puzzle);
  if (n === 9) {
    if (!singles.solved) return 'hard';
    return givens >= levels.easy.minGivens ? 'easy' : 'medium';
  }
  if (!singles.solved) return 'unrated';
  if (givens >= levels.easy.minGivens) return 'easy';
  if (givens >= levels.medium.minGivens) return 'medium';
  return 'hard';
}

/**
 * Makes one puzzle. Cells are removed in symmetric pairs; a removal is kept
 * only if the puzzle still has exactly one solution and, except for hard
 * 9x9, can still be finished with single-candidate logic.
 */
export function generateSudoku(level = 'medium', seed = 1, n = 9) {
  const spec = (SUDOKU_LEVELS[n] || {})[level];
  if (!spec) throw new Error(`Unknown sudoku level "${level}" for size ${n}`);
  const N = n * n;
  const singlesOnly = !(n === 9 && level === 'hard');
  for (let attempt = 0; attempt < 200; attempt++) {
    const rng = makeRng(`${seed}:sudoku${n === 9 ? '' : n}:${level}:${attempt}`);
    const solution = fullGrid(n, rng);
    const puzzle = solution.slice();
    const order = rng.shuffle([...Array(Math.ceil(N / 2)).keys()]); // pairs (i, N-1-i)
    let givens = N;
    for (const i of order) {
      const j = N - 1 - i;
      const drop = i === j ? 1 : 2;
      if (givens - drop < spec.minGivens) continue;
      const a = puzzle[i], b = puzzle[j];
      puzzle[i] = 0; puzzle[j] = 0;
      // A full singles solve proves the solution is unique on its own.
      const keep = singlesOnly ? solveWithSingles(puzzle).solved : countSolutions(puzzle, 2).count === 1;
      if (keep) givens -= drop;
      else { puzzle[i] = a; puzzle[j] = b; }
    }
    if (rateSudoku(puzzle) !== level) continue;
    const [br, bc] = BOXES[n];
    return { type: 'sudoku', size: n, boxRows: br, boxCols: bc, level, label: spec.label, puzzle, solution, givens };
  }
  throw new Error(`Could not make a ${level} ${n}x${n} sudoku for seed ${seed}`);
}

/** How a value is printed: 1-9, then A-G on 16x16 grids. */
export function sudokuSymbol(v) {
  return v <= 9 ? String(v) : 'ABCDEFG'[v - 10];
}

/** Independent check used by the tests and the book report. */
export function verifySudoku(item) {
  const { puzzle, solution } = item;
  const n = item.size || 9;
  if (puzzle.length !== n * n || solution.length !== n * n) return 'wrong size';
  if (!isConsistent(solution) || solution.some((v) => v < 1)) return 'solution breaks the rules';
  for (let i = 0; i < n * n; i++) {
    if (puzzle[i] && puzzle[i] !== solution[i]) return 'clue does not match the answer key';
  }
  const { count, solution: found } = countSolutions(puzzle, 2);
  if (count !== 1) return `puzzle has ${count === 0 ? 'no' : 'more than one'} solution`;
  if (found.some((v, k) => v !== solution[k])) return 'answer key is not the solution';
  if (rateSudoku(puzzle) !== item.level) return 'difficulty label does not match';
  return null;
}
