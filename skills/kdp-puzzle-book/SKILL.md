---
name: kdp-puzzle-book
description: Make a print-ready interior PDF for an Amazon KDP paperback - sudoku (6x6, 9x9, 16x16), word search, number search, word scramble or maze puzzle books with answer keys, or notebooks and journals (lined, dot grid, graph, blank, reading log, recipe, gratitude, habit tracker) - using the free KDP Puzzle Studio command line tool, and check it against KDP's margin, page-count and font rules.
---

# KDP puzzle book and notebook interiors

Use this skill when someone wants the inside pages of a paperback to sell on Amazon KDP: a sudoku book (including 6x6 for children and 16x16), a word search, number search, word scramble or maze book, a large-print puzzle book, a lined / dot grid / graph / blank notebook, or a reading log, recipe journal, gratitude journal or habit tracker. The tool makes the **interior PDF only**, not the cover.

The tool is KDP Puzzle Studio (MIT licence): https://github.com/priyahanburajan/kdp-puzzle-studio
It needs Node.js 18 or newer and nothing else: no npm install, no network.

## 1. Get the tool

```bash
git clone https://github.com/priyahanburajan/kdp-puzzle-studio.git
cd kdp-puzzle-studio
node bin/kdp-puzzle.js --help
```

If git is not available, download the repository ZIP from GitHub and unzip it.

## 2. Settle the book with the person

Ask only what you cannot sensibly default. The defaults are in brackets.

| Setting | Values | Notes |
|---|---|---|
| `kind` | `puzzles`, `notebook` | [`puzzles`] |
| `type` | `sudoku`, `wordsearch`, `numbersearch`, `scramble`, `maze` | puzzle books only [`sudoku`] |
| `sudokuSize` | 6, 9, 16 | 6x6 for children, 16x16 uses 1-9 and A-G and is always one per page [9] |
| `title`, `subtitle`, `author` | text | printed on the title page |
| `trim` | `5x8`, `5.5x8.5`, `6x9`, `7x10`, `8x10`, `8.5x8.5`, `8.5x11` | inches, width x height [`8.5x11`] |
| `count` | number of puzzles | [100] |
| `level` | `easy`, `medium`, `hard`, `progressive` | `progressive` goes easy, then medium, then hard [`progressive`] |
| `perPage` | 1 or 2 | 6x6 and 9x9 sudoku and maze only; the others are always 1 [1] |
| `largePrint` | true / false | bigger text and grids, for older readers [false] |
| `gridSize` | 8 to 25 | word search and number search grid, letters or digits per side [15]; 18 words fit best in 15 or more |
| `themes` | list of `{ "title": "...", "words": [...] }` | word search and word scramble lists; 30 built-in lists are used if not given |
| `solutions`, `howTo`, `pageNumbers` | true / false | [true] |
| `pattern` | `lined`, `dots`, `graph`, `blank`, `reading-log`, `recipe`, `gratitude`, `habit` | notebooks; the last four are fill-in journal pages [`lined`] |
| `spacing` | `wide`, `college`, `narrow` | lined notebooks [`wide`] |
| `pages` | number | notebooks: pages to fill [120] |
| `dateLine` | true / false | a "Date:" line at the top of each lined, dot, graph or blank page [false] |
| `seed` | any text | the same seed always gives the same book; change it for volume 2 |

## 3. Write a config file and build

```json
{
  "type": "sudoku",
  "title": "Large Print Sudoku",
  "subtitle": "100 easy to hard puzzles with solutions",
  "author": "Author Name",
  "trim": "8.5x11",
  "count": 100,
  "level": "progressive",
  "largePrint": true,
  "seed": "large-print-sudoku-vol-1"
}
```

```bash
node bin/kdp-puzzle.js --config book.json --out interior.pdf --report report.json
```

Any setting can also be a flag, for example `--type maze --count 60 --trim 6x9 --level easy`. There are more configs in `examples/`.

### Word search lists

Each list needs about 10 to 20 words, letters only (spaces and hyphens are dropped), each no longer than the grid. A word must not sit inside another word in the same list, forwards or backwards ("Cat" and "Caterpillar", or "Bus" and "Subway"), because it would then be hidden twice. The tool refuses such lists and names the clash; fix the list and run again. One list makes one puzzle, so give at least as many lists as `count`.

For word scrambles, each word needs at least 3 letters (at most 16), and no two words in a list may use the same letters ("Lemon" and "Melon"), because their scrambles could be swapped. Easy pages show the first letter of each answer, medium pages show the theme, and hard pages keep the theme a mystery until the answer pages.

Number searches make their own number lists; nothing needs to be supplied.

## 4. Read the result

The tool prints one line per check and exits with:

- `0`: the PDF was written and every check passed.
- `1`: the PDF was written but a check failed. Read the `FAIL` lines, change the settings and build again. Do not hand over a book with a failed check.
- `2`: nothing was written (bad settings or a bad word list). The message says what to fix.

The checks:

- page count within KDP's range for the trim (24 to 828 on white paper; 590 for 8.5 x 11), and even
- inside (gutter) margin at least KDP's minimum for the page count (0.375 in up to 150 pages, then 0.5, 0.625, 0.75, 0.875 in)
- outside, top and bottom margins at least 0.25 in, and nothing printed within 0.25 in of the edge
- smallest text at least 7 pt
- fonts embedded in full (Fira Sans, SIL Open Font License)
- no bleed: page size equals the trim size
- every puzzle checked again on its own: sudoku have exactly one solution and the answer key matches, every word or number in a search appears exactly once, every scramble uses exactly its answer's letters without spelling it, every maze has exactly one path

`NOTE` lines are advice, not failures (for example, large-print text that is still under 14 pt, or fewer word lists than puzzles).

## 5. Tell the person what to do in KDP

- Upload `interior.pdf` as the manuscript and choose the same trim size, **no bleed**, white paper.
- The cover is separate. Its spine width depends on the page count the tool printed; KDP's cover calculator and Cover Creator handle that.
- KDP lists notebooks, journals and planners as low-content books (tick the low-content box; no free KDP ISBN). Puzzle books are generally not low-content.
- KDP asks whether a book contains AI-generated text, images or translations. The puzzles are made by ordinary code, not by an AI model, but the answer covers the whole book (cover, word lists, descriptions), so the person should answer for how they made all of it.
- KDP's rules change; the help pages at kdp.amazon.com are the final word.

## Do not

- Do not claim the book is approved by Amazon. The checks follow KDP's published rules; KDP's own review decides.
- Do not add bleed or change the page size by hand; build again with different settings instead.
- Do not edit the PDF afterwards to add pages; that breaks the gutter and page-count checks.
