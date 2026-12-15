// Word scramble: each word in a themed list is shown with its letters mixed
// up. The checks make sure every scramble uses exactly the letters of its
// answer, never shows the answer itself, and that no two answers in a list
// are anagrams of each other (which would make a scramble ambiguous).

import { makeRng } from './rng.js';
import { gridForm } from './wordsearch.js';

export const SCRAMBLE_LEVELS = {
  easy: { label: 'Easy', note: 'The first letter of each word is given.' },
  medium: { label: 'Medium', note: 'The theme is given at the top of the page.' },
  hard: { label: 'Hard', note: 'The theme is a mystery until you check the answers.' },
};

const sortedLetters = (s) => [...gridForm(s)].sort().join('');

/** Problems with a list, in plain words; an empty list means it can be used. */
export function checkScrambleList(words) {
  const problems = [];
  const seen = new Map();
  for (const w of words) {
    const text = String(w).trim();
    if (!text) continue;
    const g = gridForm(text);
    if (g.length < 3) { problems.push(`"${w}" is too short to scramble (it needs at least 3 letters A-Z).`); continue; }
    if (g.length > 16) { problems.push(`"${w}" is too long for a scramble line (at most 16 letters).`); continue; }
    if (new Set(g).size === 1) { problems.push(`"${w}" cannot be scrambled because all its letters are the same.`); continue; }
    const key = sortedLetters(text);
    if (seen.has(key)) {
      const other = seen.get(key);
      problems.push(gridForm(other) === g
        ? `"${w}" is listed twice.`
        : `"${other}" and "${w}" use the same letters, so their scrambles could be swapped. Remove one of them.`);
      continue;
    }
    seen.set(key, text);
  }
  return problems;
}

function scrambleWord(text, rng) {
  const parts = text.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[\s-]+/)
    .map((p) => p.replace(/[^A-Z]/g, '')).filter(Boolean);
  const answer = parts.join(' ');
  for (let t = 0; t < 50; t++) {
    const mixed = parts.map((p) => {
      if (p.length < 3) return p;
      let out = p;
      for (let k = 0; k < 20 && out === p; k++) out = rng.shuffle([...p]).join('');
      return out;
    }).join(' ');
    if (mixed !== answer && mixed.replace(/ /g, '') !== answer.replace(/ /g, '')) return mixed;
  }
  return null;
}

/** Makes one scramble page from a theme title and a list of words. */
export function generateScramble({ title = '', words, level = 'medium', seed = 1 }) {
  const spec = SCRAMBLE_LEVELS[level];
  if (!spec) throw new Error(`Unknown word scramble level "${level}"`);
  const problems = checkScrambleList(words);
  if (problems.length) throw new Error(problems.join(' '));
  const display = words.map((w) => String(w).trim()).filter(Boolean);
  const rng = makeRng(`${seed}:scramble:${title}:${level}`);
  const entries = display.map((answer) => {
    const scrambled = scrambleWord(answer, rng);
    if (!scrambled) throw new Error(`"${answer}" could not be scrambled.`);
    return { answer, scrambled, first: gridForm(answer)[0] };
  });
  return { type: 'scramble', level, label: spec.label, title, entries };
}

/** Independent check used by the tests and the book report. */
export function verifyScramble(item) {
  const answers = item.entries.map((e) => e.answer);
  const listProblems = checkScrambleList(answers);
  if (listProblems.length) return listProblems[0];
  for (const e of item.entries) {
    if (sortedLetters(e.scrambled) !== sortedLetters(e.answer)) return `"${e.scrambled}" does not use the letters of "${e.answer}"`;
    if (gridForm(e.scrambled) === gridForm(e.answer)) return `"${e.answer}" is not scrambled`;
    if (e.first !== gridForm(e.answer)[0]) return `first-letter hint for "${e.answer}" is wrong`;
  }
  return null;
}
