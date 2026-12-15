# KDP Puzzle Studio

Free, open-source maker of print-ready interiors for Amazon KDP paperbacks: sudoku (6x6, 9x9 and 16x16), word search, number search, word scramble and maze books with answer keys, plus notebooks and journals: lined, dot grid, graph and blank pages, reading logs, recipe journals, gratitude journals and habit trackers.

It runs in your browser. There is nothing to install, no account, no subscription, and nothing is uploaded anywhere.

**Open the app: https://priyahanburajan.github.io/kdp-puzzle-studio/**

![The app: settings on the left, a page preview on the right and a Download PDF button](docs/web-app.png)

![Large print sudoku: an easy puzzle, a hard puzzle and a page of solutions](docs/sudoku.png)

![Word search: two puzzles from different themes and a page of solutions with the words marked](docs/word-search.png)

![Mazes from easy to hard, and the solutions with the path drawn](docs/maze.png)

![More puzzles: 6x6 sudoku for children, 16x16 sudoku, number search and word scramble](docs/more-puzzles.png)

![Journal pages: reading log, recipe, gratitude and habit tracker](docs/journals.png)

![Notebook pages: title page, lined page with a date line, dot grid and graph paper](docs/notebooks.png)

Sample PDFs (24 pages each): [large print sudoku](docs/samples/large-print-sudoku-sample.pdf), [word search](docs/samples/word-search-sample.pdf), [mazes](docs/samples/kids-mazes-sample.pdf), [gratitude journal](docs/samples/gratitude-journal-sample.pdf).

## What it makes

| Book | Options |
|---|---|
| Sudoku | 9 x 9 classic, 6 x 6 for children, or 16 x 16 (1-9 and A-G); easy, medium, hard or a mix that gets harder; 1 or 2 per page; large print |
| Word search | 30 built-in themed word lists or your own; grid 8 to 25 letters wide; easy (across and down), medium (adds diagonals), hard (all 8 directions, backwards too) |
| Number search | numbers of 4 to 8 digits hidden in a grid of digits; same levels and grid sizes as word search |
| Word scramble | one themed list per page; easy gives the first letter, medium gives the theme, hard keeps the theme a mystery until the answers |
| Maze | three sizes from easy to hard; 1 or 2 per page; START and FINISH marked |
| Notebook or journal | lined (wide, college or narrow), dot grid, graph or blank pages with an optional date line, or fill-in pages: reading log, recipe journal, gratitude journal, monthly habit tracker |

Every book can have a title page, a "How to play" page, numbered pages and an answer key at the back. Trim sizes: 5 x 8, 5.5 x 8.5, 6 x 9, 7 x 10, 8 x 10, 8.5 x 8.5 and 8.5 x 11 inches.

![A title page and the "How to play" page of a large print sudoku book](docs/title-and-how-to.png)

## Why another puzzle generator

Many free generators make one puzzle page at a time. This one makes the whole interior in a second or two, and it checks its own work:

- Every finished sudoku is solved again to prove it has exactly one solution, and the answer key is compared with that solution. For 9 x 9, easy and medium puzzles can be finished with basic logic alone and hard ones need more than that; 6 x 6 and 16 x 16 puzzles get harder by giving fewer clues.
- Every word in a word search is searched for again in all 8 directions and must appear exactly once. Lists where one word hides inside another ("Cat" in "Caterpillar", or "Bus" backwards in "Subway") are refused with a message saying which words clash.
- Every number in a number search is checked the same way. In a word scramble, every scramble must use exactly the letters of its answer and must not spell the answer, and lists with two words made of the same letters (LEMON and MELON) are refused.
- Every maze is checked to have one path from START to FINISH, with no loops and no closed-off areas, and the drawn answer is that path.
- The layout follows KDP's paperback rules: the inside margin grows with the page count as KDP's table requires, outside margins stay at least 0.25 in, the page count is even and inside KDP's range, text is at least 7 pt and the fonts are embedded in full.

The app shows the result of each check next to the download button. The same checks run on the command line and in the test suite.

## Three ways to use it

### In the browser

Open https://priyahanburajan.github.io/kdp-puzzle-studio/, choose the book, look through the pages in the preview and press Download PDF.

To run your own copy, download this repository and serve the folder with any static web server, for example `python3 -m http.server 8000`, then open http://localhost:8000. (Opening `index.html` straight from disk does not work, because browsers block scripts and fonts loaded that way.)

### On the command line

You need Node.js 18 or newer. There are no packages to install.

```bash
git clone https://github.com/priyahanburajan/kdp-puzzle-studio.git
cd kdp-puzzle-studio
node bin/kdp-puzzle.js --config examples/large-print-sudoku.json --out sudoku.pdf
node bin/kdp-puzzle.js --type maze --count 60 --trim 6x9 --level progressive --out mazes.pdf
node bin/kdp-puzzle.js --kind notebook --pattern dots --pages 150 --trim 7x10 --out dots.pdf
node bin/kdp-puzzle.js --type sudoku --sudoku-size 6 --count 120 --per-page 2 --large-print --out kids-sudoku.pdf
node bin/kdp-puzzle.js --kind notebook --pattern recipe --pages 100 --trim 8x10 --out recipes.pdf
node bin/kdp-puzzle.js --help
```

It prints each KDP check as PASS or FAIL and exits with 0 when everything passed, 1 when a check failed and 2 when it could not make the book (the message says why). Ready-made settings are in [examples/](examples/).

Your own word lists (for word searches and word scrambles) go in a JSON file, one list per puzzle:

```json
[
  { "title": "In the Spice Box", "words": ["Cumin", "Turmeric", "Cardamom", "Cinnamon", "Clove", "Nutmeg"] },
  { "title": "Fruit Bowl", "words": ["Mango", "Banana", "Papaya", "Guava", "Orange", "Grape"] }
]
```

```bash
node bin/kdp-puzzle.js --type wordsearch --words my-lists.json --count 2 --out word-search.pdf
```

The same seed always gives the same book, so a book can be made again exactly. Use a new `--seed` for volume 2.

### With an AI agent

[skills/kdp-puzzle-book/SKILL.md](skills/kdp-puzzle-book/SKILL.md) is an Agent Skill. It tells an AI agent that supports Agent Skills (Claude Code, for example) how to set up a book with you, run the tool, read the checks and explain the KDP upload steps. Copy the `kdp-puzzle-book` folder into your agent's skills folder, or point the agent at this repository.

## Publishing on KDP

1. Make the interior here and check that every line in the KDP checklist passes.
2. In KDP, create a paperback, choose the same trim size, white paper and **no bleed**, and upload the PDF as the manuscript.
3. Make the cover separately. Its spine width depends on the page count, which KDP's cover calculator and Cover Creator work out for you.
4. Look through KDP's print previewer before you publish.

These checks follow the rules on KDP's help pages, but KDP's own review has the final say, and KDP can change its rules. Check [Set trim size, bleed and margins](https://kdp.amazon.com/help/topic/GVBQ3CMEQW3W2VL6) and the [paperback submission guidelines](https://kdp.amazon.com/help/topic/G201857950) if anything looks different.

## Questions

**Can I sell the books I make?** Yes. The books are yours. No credit is needed, though a link back is always welcome.

**What about the font?** The books use Fira Sans, embedded in full in every PDF. It is under the SIL Open Font License, which allows embedding it in documents you sell. The licence is in [fonts/OFL.txt](fonts/OFL.txt).

**Is my book a low-content book?** KDP lists notebooks, journals, planners and log books as low-content books, and says puzzle and coloring books are generally not low-content. See KDP's [low-content books](https://kdp.amazon.com/help/topic/GGE5T76TWKA85DJM) page.

**Do I have to tell KDP the book is AI-generated?** KDP asks whether a book contains AI-generated text, images or translations. The puzzles here come from ordinary code (a sudoku solver, a word placer and a maze generator), not from an AI model. Your answer covers the whole book, though, including the cover, the word lists and the description, so answer for how you made all of it. KDP explains the difference in its [content guidelines](https://kdp.amazon.com/help/topic/G200672390).

**Can it make a crossword, cryptogram, kakuro or coloring book?** Not yet. Ideas and pull requests are welcome; see below.

**Could a scramble have a second answer?** The tool checks that no two words in one list use the same letters, but it has no dictionary, so a scramble could also spell some other English word. The page theme and the answer key settle it.

**Is anything sent to a server?** No. The browser app is plain HTML and JavaScript. The PDF is built on your computer.

## How it works

Everything is plain JavaScript (ES modules) with no dependencies. The browser app and the command line share the same code:

| File | What it does |
|---|---|
| `src/sudoku.js` | sudoku maker (6x6, 9x9, 16x16), solver, uniqueness check and difficulty rating |
| `src/wordsearch.js` | word and number placement, clash check and the "exactly once" check |
| `src/scramble.js` | word scramble maker and its checks |
| `src/templates.js` | reading log, recipe, gratitude and habit tracker pages |
| `src/maze.js` | maze maker (depth-first carving) and solver (breadth-first search) |
| `src/book.js` | page layout, KDP margin table and the KDP checklist |
| `src/pdf.js`, `src/ttf.js` | a small PDF writer that embeds TrueType fonts in full |
| `src/themes.js` | the 30 built-in word lists |
| `web/` | the browser app |
| `bin/kdp-puzzle.js` | the command line |

Run the tests with `npm test` (or `node --test`). They make hundreds of puzzles and check each one, check that broken puzzles are caught, build books of every type at every trim size with and without large print, check the wider inside margins of long books, and check that the PDF structure is sound.

## Contributing

Bug reports, word lists and new puzzle types are welcome. Please open an issue first for anything large. New word lists must pass `checkWordList` at every level; the tests check this.

## Licence

Code: MIT, see [LICENSE](LICENSE). Font: Fira Sans, SIL Open Font License 1.1, see [fonts/OFL.txt](fonts/OFL.txt).

Made by Dr. Priyah Anburajan ([@priyahanburajan](https://github.com/priyahanburajan)).
