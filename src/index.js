// One call that turns settings into a KDP-ready interior PDF and a report.

import { parseTTF } from './ttf.js';
import { layoutBook, kdpReport, defaultSettings, TRIMS } from './book.js';
import { buildPdf } from './pdf.js';
import { THEMES } from './themes.js';
import { checkWordList } from './wordsearch.js';

export { defaultSettings, TRIMS, THEMES, checkWordList };
export { generateSudoku, verifySudoku, SUDOKU_SIZES } from './sudoku.js';
export { generateWordSearch, generateNumberSearch, verifyWordSearch } from './wordsearch.js';
export { generateScramble, verifyScramble, checkScrambleList } from './scramble.js';
export { TEMPLATES } from './templates.js';
export { generateMaze, verifyMaze } from './maze.js';

/**
 * fontBytes: { regular: Uint8Array, bold: Uint8Array } (Fira Sans by default).
 * deflate: optional async compressor (zlib format) to make the file smaller.
 */
export async function createBook(settings, fontBytes, { deflate = null, onlyLayout = false } = {}) {
  const fonts = { regular: parseTTF(fontBytes.regular), bold: parseTTF(fontBytes.bold) };
  const book = layoutBook(settings, fonts);
  const report = kdpReport(book);
  if (onlyLayout) return { book, report, fonts };
  const s = book.settings;
  const pdf = await buildPdf({
    pages: book.pages,
    size: book.size,
    fonts,
    deflate,
    info: { title: s.title, author: s.author, subject: s.subtitle },
  });
  return { pdf, book, report, fonts };
}
