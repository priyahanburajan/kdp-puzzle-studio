import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateSudoku, verifySudoku, countSolutions, rateSudoku } from '../src/sudoku.js';
import { generateWordSearch, generateNumberSearch, verifyWordSearch, checkWordList, findWord } from '../src/wordsearch.js';
import { generateScramble, verifyScramble, checkScrambleList } from '../src/scramble.js';
import { generateMaze, verifyMaze, N, E, S, W } from '../src/maze.js';
import { THEMES } from '../src/themes.js';
import { kdpGutter, TRIMS } from '../src/book.js';
import { createBook } from '../src/index.js';

const fonts = {
  regular: readFileSync(new URL('../fonts/FiraSans-Regular.ttf', import.meta.url)),
  bold: readFileSync(new URL('../fonts/FiraSans-Bold.ttf', import.meta.url)),
};

test('every sudoku has exactly one solution and the stated difficulty', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    for (let k = 0; k < 30; k++) {
      const s = generateSudoku(level, `t${k}`);
      assert.equal(verifySudoku(s), null, `${level} #${k}`);
      assert.equal(rateSudoku(s.puzzle), level);
    }
  }
});

test('6x6 and 16x16 sudoku have one solution and the right box shapes', () => {
  for (const n of [6, 16]) {
    for (const level of ['easy', 'medium', 'hard']) {
      for (let k = 0; k < (n === 6 ? 30 : 5); k++) {
        const s = generateSudoku(level, `n${n}-${k}`, n);
        assert.equal(s.size, n);
        assert.equal(s.puzzle.length, n * n);
        assert.equal(verifySudoku(s), null, `${n} ${level} #${k}`);
      }
    }
  }
  const six = generateSudoku('easy', 'box', 6);
  // Every 2-row x 3-column box of the answer holds 1..6 once.
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 2; bc++) {
      const cells = [];
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) cells.push(six.solution[(br * 2 + r) * 6 + bc * 3 + c]);
      assert.deepEqual(cells.sort(), [1, 2, 3, 4, 5, 6]);
    }
  }
});

test('the sudoku check catches a wrong answer key and a second solution', () => {
  const s = generateSudoku('medium', 'x');
  const badKey = { ...s, solution: s.solution.slice() };
  const i = s.puzzle.findIndex((v) => v === 0);
  const j = s.puzzle.findIndex((v, k) => v === 0 && k !== i && Math.floor(k / 9) === Math.floor(i / 9));
  [badKey.solution[i], badKey.solution[j]] = [badKey.solution[j], badKey.solution[i]];
  assert.notEqual(verifySudoku(badKey), null);
  assert.equal(countSolutions(new Array(81).fill(0), 2).count, 2);
});

test('the same seed gives the same puzzles', () => {
  assert.deepEqual(generateSudoku('hard', 'same').puzzle, generateSudoku('hard', 'same').puzzle);
  assert.deepEqual(generateMaze({ level: 'medium', seed: 'same' }).walls, generateMaze({ level: 'medium', seed: 'same' }).walls);
});

test('every built-in word list works at every level', () => {
  for (const t of THEMES) {
    assert.deepEqual(checkWordList(t.words, 15), [], t.title);
    for (const level of ['easy', 'medium', 'hard']) {
      const w = generateWordSearch({ title: t.title, words: t.words, size: 15, level, seed: 3 });
      assert.equal(verifyWordSearch(w), null, `${t.title} ${level}`);
    }
  }
});

test('word lists that would hide a word twice are refused', () => {
  assert.equal(checkWordList(['Cat', 'Caterpillar'], 15).length, 1);
  assert.equal(checkWordList(['Bus', 'Subway'], 15).length, 1, 'reversed copies count');
  assert.equal(checkWordList(['Apple', 'apple'], 15).length, 1, 'duplicates');
  assert.equal(checkWordList(['Supercalifragilistic'], 15).length, 1, 'too long');
  assert.throws(() => generateWordSearch({ words: ['Cat', 'Caterpillar'], size: 15 }));
});

test('number searches hide every number exactly once', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    for (const size of [10, 15, 20]) {
      for (let k = 0; k < 5; k++) {
        const w = generateNumberSearch({ size, level, seed: k });
        assert.equal(verifyWordSearch(w), null, `${level} ${size} #${k}`);
        assert.ok(w.grid.every((row) => /^[0-9]+$/.test(row)));
        assert.deepEqual(checkWordList(w.words, size, level, 'digits'), []);
      }
    }
  }
  assert.equal(checkWordList(['1234', '91234'], 15, 'hard', 'digits').length, 1, 'a number inside another');
});

test('word scrambles use the right letters and never show the answer', () => {
  for (const t of THEMES) {
    assert.deepEqual(checkScrambleList(t.words), [], t.title);
    for (const level of ['easy', 'medium', 'hard']) {
      const s = generateScramble({ title: t.title, words: t.words, level, seed: 2 });
      assert.equal(verifyScramble(s), null, `${t.title} ${level}`);
    }
  }
  assert.equal(checkScrambleList(['Lemon', 'Melon']).length, 1, 'anagrams are refused');
  assert.equal(checkScrambleList(['Ox']).length, 1, 'too short');
  const s = generateScramble({ title: 'X', words: ['Rolling Pin', 'Apple', 'Ice cream'], level: 'easy', seed: 1 });
  const broken = { ...s, entries: s.entries.map((e, i) => (i ? e : { ...e, scrambled: e.answer.toUpperCase() })) };
  assert.notEqual(verifyScramble(broken), null, 'an unscrambled word is caught');
});

test('a palindrome placed once is counted once', () => {
  assert.equal(findWord(['XLEVELX'], 'LEVEL'), 1);
});

test('every maze has one way through, and broken mazes are caught', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    for (let k = 0; k < 20; k++) assert.equal(verifyMaze(generateMaze({ level, seed: k })), null);
  }
  const m = generateMaze({ level: 'easy', seed: 1 });
  // Knock down one more wall: that makes a loop, so two ways through.
  outer: for (let r = 0; r < m.rows; r++) {
    for (let c = 0; c < m.cols - 1; c++) {
      if (m.walls[r][c] & E) { m.walls[r][c] &= ~E; m.walls[r][c + 1] &= ~W; break outer; }
    }
  }
  assert.notEqual(verifyMaze(m), null);

  // A loop in one place and a closed-off cell in another keeps the passage
  // count right, so this needs the reachability check.
  // Pick a maze whose bottom-left cell has one passage, then close that
  // passage and open a wall elsewhere to make a loop.
  let q, seed = 0;
  do {
    q = generateMaze({ level: 'medium', seed: seed++ });
  } while (((q.walls[q.rows - 1][0] & N) ? 0 : 1) + ((q.walls[q.rows - 1][0] & E) ? 0 : 1) !== 1);
  const last = q.rows - 1;
  if (!(q.walls[last][0] & N)) { q.walls[last][0] |= N; q.walls[last - 1][0] |= S; }
  else { q.walls[last][0] |= E; q.walls[last][1] |= W; }
  let opened = false;
  for (let c = 0; c < q.cols - 1 && !opened; c++) {
    if (q.walls[0][c] & E) { q.walls[0][c] &= ~E; q.walls[0][c + 1] &= ~W; opened = true; }
  }
  assert.ok(opened);
  assert.match(verifyMaze(q), /cannot be reached/);
});

test('gutter follows the KDP page-count table', () => {
  assert.equal(kdpGutter(24), 0.375);
  assert.equal(kdpGutter(150), 0.375);
  assert.equal(kdpGutter(151), 0.5);
  assert.equal(kdpGutter(300), 0.5);
  assert.equal(kdpGutter(301), 0.625);
  assert.equal(kdpGutter(700), 0.75);
  assert.equal(kdpGutter(828), 0.875);
  assert.equal(kdpGutter(829), null);
});

test('books of every type and trim pass the KDP checks', async () => {
  const kinds = [
    { type: 'sudoku', count: 12 },
    { type: 'wordsearch', count: 8 },
    { type: 'maze', count: 10, perPage: 2 },
    { type: 'sudoku', sudokuSize: 6, count: 8, perPage: 2 },
    { type: 'sudoku', sudokuSize: 16, count: 4 },
    { type: 'numbersearch', count: 4 },
    { type: 'scramble', count: 4 },
    { kind: 'notebook', pattern: 'reading-log', pages: 24 },
    { kind: 'notebook', pattern: 'recipe', pages: 24 },
    { kind: 'notebook', pattern: 'gratitude', pages: 24 },
    { kind: 'notebook', pattern: 'habit', pages: 24 },
    { kind: 'notebook', pattern: 'dots', pages: 40 },
    { kind: 'notebook', pattern: 'graph', pages: 30, dateLine: true },
    { kind: 'notebook', pattern: 'lined', spacing: 'college', pages: 60 },
  ];
  for (const trim of Object.keys(TRIMS)) {
    for (const k of kinds) {
      for (const largePrint of [false, true]) {
        const { report, book } = await createBook({ ...k, trim, largePrint, seed: 'matrix' }, fonts, { onlyLayout: true });
        const failed = report.checks.filter((c) => !c.ok).map((c) => c.text);
        assert.deepEqual(failed, [], `${trim} ${JSON.stringify(k)} large=${largePrint}`);
        assert.ok(book.pages.length % 2 === 0 && book.pages.length >= 24);
      }
    }
  }
});

test('long books get the wider inside margin KDP asks for', async () => {
  const cases = [
    [{ type: 'sudoku', count: 140, level: 'easy', trim: '8.5x11' }, 0.5],
    [{ kind: 'notebook', pattern: 'lined', pages: 400, trim: '6x9' }, 0.625],
    [{ kind: 'notebook', pattern: 'blank', pages: 650, trim: '5x8' }, 0.75],
  ];
  for (const [settings, gutter] of cases) {
    const { report, book } = await createBook(settings, fonts, { onlyLayout: true });
    assert.deepEqual(report.checks.filter((c) => !c.ok).map((c) => c.text), []);
    assert.ok(book.margins.inside >= gutter, `${JSON.stringify(settings)}: ${book.margins.inside}`);
  }
});

test('the "How to play" page mentions solutions only when the book has them', async () => {
  for (const type of ['sudoku', 'wordsearch', 'numbersearch', 'scramble', 'maze']) {
    for (const solutions of [true, false]) {
      const { book } = await createBook({ type, count: 3, solutions }, fonts, { onlyLayout: true });
      const text = book.pages[1].ops.filter((o) => o.op === 'text').map((o) => o.text).join(' ');
      assert.ok(text.includes('How to Play'));
      assert.equal(/Solutions are at the back/.test(text), solutions, `${type} solutions=${solutions}`);
      assert.equal(book.pages.some((p) => p.kind === 'solutions'), solutions);
    }
  }
});

test('the PDF is well formed and embeds both fonts in full', async () => {
  const { pdf } = await createBook({ type: 'sudoku', count: 4, trim: '6x9' }, fonts);
  const text = Buffer.from(pdf).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
  const startxref = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.ok(text.slice(startxref).startsWith('xref'));
  const entries = text.slice(startxref).split('\n').slice(3).filter((l) => / n $/.test(l));
  entries.forEach((line, i) => {
    const offset = Number(line.slice(0, 10));
    assert.ok(text.slice(offset).startsWith(`${i + 1} 0 obj`), `object ${i + 1}`);
  });
  assert.equal((text.match(/\/FontFile2/g) || []).length, 2);
  assert.equal((text.match(/\/Length1 (\d+)/g) || []).length, 2);
  assert.ok(text.includes(`/Length1 ${fonts.regular.length}`), 'whole font file, not a subset');
});
