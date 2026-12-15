// Rectangular mazes with exactly one path between any two cells ("perfect"
// mazes), so the solution printed in the back is the only way through.

import { makeRng } from './rng.js';

export const MAZE_LEVELS = {
  easy: { label: 'Easy', cols: 10, rows: 12 },
  medium: { label: 'Medium', cols: 16, rows: 20 },
  hard: { label: 'Hard', cols: 24, rows: 30 },
};

// Wall bits for each cell.
export const N = 1, E = 2, S = 4, W = 8;
const MOVES = [[N, -1, 0, S], [E, 0, 1, W], [S, 1, 0, N], [W, 0, -1, E]];

/**
 * Makes one maze. walls[r][c] holds the walls still standing around each
 * cell. The entrance is the top wall of the top-left cell, the exit the
 * bottom wall of the bottom-right cell.
 */
export function generateMaze({ level = 'medium', seed = 1, cols, rows } = {}) {
  const spec = MAZE_LEVELS[level];
  if (!spec) throw new Error(`Unknown maze level "${level}"`);
  const nc = cols || spec.cols, nr = rows || spec.rows;
  const rng = makeRng(`${seed}:maze:${level}:${nc}x${nr}`);
  const walls = [...Array(nr)].map(() => new Array(nc).fill(N | E | S | W));
  const seen = [...Array(nr)].map(() => new Array(nc).fill(false));
  // Depth-first carving with an explicit stack (long, winding corridors).
  const stack = [[rng.int(nr), rng.int(nc)]];
  seen[stack[0][0]][stack[0][1]] = true;
  while (stack.length) {
    const [r, c] = stack[stack.length - 1];
    const options = MOVES.filter(([, dr, dc]) => {
      const rr = r + dr, cc = c + dc;
      return rr >= 0 && rr < nr && cc >= 0 && cc < nc && !seen[rr][cc];
    });
    if (!options.length) { stack.pop(); continue; }
    const [bit, dr, dc, back] = rng.pick(options);
    walls[r][c] &= ~bit;
    walls[r + dr][c + dc] &= ~back;
    seen[r + dr][c + dc] = true;
    stack.push([r + dr, c + dc]);
  }
  walls[0][0] &= ~N; // entrance
  walls[nr - 1][nc - 1] &= ~S; // exit
  const path = solveMaze(walls);
  return { type: 'maze', level, label: spec.label, cols: nc, rows: nr, walls, path };
}

/** Breadth-first search from the entrance cell to the exit cell. */
export function solveMaze(walls) {
  const nr = walls.length, nc = walls[0].length;
  const prev = [...Array(nr)].map(() => new Array(nc).fill(null));
  const queue = [[0, 0]];
  prev[0][0] = [-1, -1];
  while (queue.length) {
    const [r, c] = queue.shift();
    if (r === nr - 1 && c === nc - 1) break;
    for (const [bit, dr, dc] of MOVES) {
      if (walls[r][c] & bit) continue;
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || rr >= nr || cc < 0 || cc >= nc || prev[rr][cc]) continue;
      prev[rr][cc] = [r, c];
      queue.push([rr, cc]);
    }
  }
  if (!prev[nr - 1][nc - 1]) return null;
  const path = [];
  let cur = [nr - 1, nc - 1];
  while (cur[0] >= 0) { path.push(cur); cur = prev[cur[0]][cur[1]]; }
  return path.reverse();
}

/** Independent check used by the tests and the book report. */
export function verifyMaze(item) {
  const { walls, path } = item;
  const nr = walls.length, nc = walls[0].length;
  // Walls must agree on both sides, and the outer edge must be closed except
  // for the entrance and the exit.
  let openings = 0;
  for (let r = 0; r < nr; r++) {
    for (let c = 0; c < nc; c++) {
      const w = walls[r][c];
      if (c + 1 < nc && !!(w & E) !== !!(walls[r][c + 1] & W)) return 'walls disagree';
      if (r + 1 < nr && !!(w & S) !== !!(walls[r + 1][c] & N)) return 'walls disagree';
      if (r === 0 && !(w & N)) openings++;
      if (r === nr - 1 && !(w & S)) openings++;
      if (c === 0 && !(w & W)) openings++;
      if (c === nc - 1 && !(w & E)) openings++;
      if (r === 0 && !(w & N) && c !== 0) return 'unexpected gap in the top edge';
      if (r === nr - 1 && !(w & S) && c !== nc - 1) return 'unexpected gap in the bottom edge';
    }
  }
  if (openings !== 2) return 'the outer wall must have exactly two openings';
  // A perfect maze is a spanning tree: cells - 1 passages and all connected.
  let passages = 0;
  for (let r = 0; r < nr; r++) {
    for (let c = 0; c < nc; c++) {
      if (c + 1 < nc && !(walls[r][c] & E)) passages++;
      if (r + 1 < nr && !(walls[r][c] & S)) passages++;
    }
  }
  if (passages !== nr * nc - 1) return 'maze has loops or closed-off parts';
  // With cells - 1 passages, every cell reachable means no loops either.
  const reached = [...Array(nr)].map(() => new Array(nc).fill(false));
  const stack = [[0, 0]];
  reached[0][0] = true;
  let count = 1;
  while (stack.length) {
    const [r, c] = stack.pop();
    for (const [bit, dr, dc] of MOVES) {
      const rr = r + dr, cc = c + dc;
      if (walls[r][c] & bit || rr < 0 || rr >= nr || cc < 0 || cc >= nc || reached[rr][cc]) continue;
      reached[rr][cc] = true;
      count++;
      stack.push([rr, cc]);
    }
  }
  if (count !== nr * nc) return 'some parts of the maze cannot be reached';
  const solved = solveMaze(walls);
  if (!solved) return 'no way through';
  if (!path || path.length !== solved.length || path.some(([r, c], k) => r !== solved[k][0] || c !== solved[k][1])) {
    return 'answer-key path is not the way through';
  }
  return null;
}
