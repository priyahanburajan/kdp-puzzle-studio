// Fill-in journal pages: reading log, recipe journal, gratitude journal and
// monthly habit tracker. Each function draws one page inside page.box.

const IN = 72;

export const TEMPLATES = {
  'reading-log': 'Reading log (one book per page)',
  recipe: 'Recipe journal (one recipe per page)',
  gratitude: 'Gratitude journal (daily prompts)',
  habit: 'Habit tracker (one month per page)',
};

const LINE = { w: 0.5, gray: 0.5 };

function heading(ops, box, text, size) {
  ops.push({ op: 'text', x: box.x + box.w / 2, y: box.y + size, size, align: 'center', font: 'bold', text });
  return box.y + size * 1.9;
}

/** "Label: ______" on one line; returns the y below it. */
function field(ops, fonts, x, y, w, label, size) {
  ops.push({ op: 'text', x, y, size, font: 'bold', text: label });
  const lx = x + fonts.bold.measure(`${label} `, size);
  ops.push({ op: 'line', x1: lx, y1: y + 2, x2: x + w, y2: y + 2, ...LINE });
}

/** A small bold label followed by evenly spaced writing lines. */
function linedBlock(ops, x, y, w, h, label, size, spacing) {
  let top = y;
  if (label) {
    ops.push({ op: 'text', x, y: y + size, size, font: 'bold', text: label });
    top = y + size * 1.4;
  }
  let count = 0;
  for (let yy = top + spacing; yy <= y + h + 0.01; yy += spacing) {
    ops.push({ op: 'line', x1: x, y1: yy, x2: x + w, y2: yy, ...LINE });
    count++;
  }
  return count;
}

function numberedLines(ops, x, y, w, n, size, spacing) {
  for (let k = 0; k < n; k++) {
    const yy = y + (k + 1) * spacing;
    ops.push({ op: 'text', x, y: yy - 3, size, text: `${k + 1}.` });
    ops.push({ op: 'line', x1: x + size * 1.4, y1: yy, x2: x + w, y2: yy, ...LINE });
  }
  return y + n * spacing;
}

export function drawTemplate(kind, page, scale, fonts) {
  const { box, ops } = page;
  const fs = 11 * scale; // labels
  const sp = 0.3 * IN * Math.sqrt(scale); // writing-line spacing
  const row = sp * 1.15;

  if (kind === 'reading-log') {
    let y = heading(ops, box, 'Reading Log', 18 * scale);
    field(ops, fonts, box.x, y, box.w, 'Title:', fs); y += row;
    field(ops, fonts, box.x, y, box.w, 'Author:', fs); y += row;
    const half = box.w / 2 - fs;
    field(ops, fonts, box.x, y, half, 'Started:', fs);
    field(ops, fonts, box.x + box.w / 2 + fs, y, half, 'Finished:', fs); y += row;
    field(ops, fonts, box.x, y, half, 'Genre:', fs);
    field(ops, fonts, box.x + box.w / 2 + fs, y, half, 'Pages:', fs); y += row;
    ops.push({ op: 'text', x: box.x, y, size: fs, font: 'bold', text: 'Rating:' });
    const rx = box.x + fonts.bold.measure('Rating: ', fs) + fs * 0.6;
    for (let k = 0; k < 5; k++) ops.push({ op: 'circle', cx: rx + k * fs * 1.5, cy: y - fs * 0.35, r: fs * 0.48, stroke: 0.8, gray: 0.3 });
    y += row * 0.9;
    const rest = box.y + box.h - y;
    const quoteH = Math.max(sp * 3 + fs * 1.4, rest * 0.25);
    linedBlock(ops, box.x, y, box.w, rest - quoteH - fs, 'My thoughts', fs, sp);
    linedBlock(ops, box.x, box.y + box.h - quoteH, box.w, quoteH, 'Favourite quote', fs, sp);
    return;
  }

  if (kind === 'recipe') {
    let y = heading(ops, box, 'Recipe', 18 * scale);
    field(ops, fonts, box.x, y, box.w, 'Name:', fs); y += row;
    const third = box.w / 3;
    field(ops, fonts, box.x, y, third - fs * 0.6, 'Serves:', fs);
    field(ops, fonts, box.x + third, y, third - fs * 0.6, 'Prep:', fs);
    field(ops, fonts, box.x + 2 * third, y, third, 'Cook:', fs); y += row;
    const notesH = sp * 3 + fs * 1.4;
    const mainH = box.y + box.h - y - notesH - fs;
    if (box.w >= 5.5 * IN) {
      const leftW = box.w * 0.38, gap = box.w * 0.05;
      linedBlock(ops, box.x, y, leftW, mainH, 'Ingredients', fs, sp);
      linedBlock(ops, box.x + leftW + gap, y, box.w - leftW - gap, mainH, 'Method', fs, sp);
    } else {
      const ingH = mainH * 0.42;
      linedBlock(ops, box.x, y, box.w, ingH, 'Ingredients', fs, sp);
      linedBlock(ops, box.x, y + ingH + fs * 0.6, box.w, mainH - ingH - fs * 0.6, 'Method', fs, sp);
    }
    linedBlock(ops, box.x, box.y + box.h - notesH, box.w, notesH, 'Notes', fs, sp);
    return;
  }

  if (kind === 'gratitude') {
    let y = box.y;
    field(ops, fonts, box.x, y + fs, box.w * 0.6, 'Date:', fs); y += row * 1.4;
    const prompt = (text) => { ops.push({ op: 'text', x: box.x, y: y + fs, size: fs, font: 'bold', text }); y += fs * 1.4; };
    prompt('Today I am grateful for');
    y = numberedLines(ops, box.x, y, box.w, 3, fs, sp) + sp * 0.6;
    prompt('Something good that happened today');
    y = numberedLines(ops, box.x, y, box.w, 2, fs, sp) + sp * 0.6;
    prompt('Something I am looking forward to');
    y = numberedLines(ops, box.x, y, box.w, 1, fs, sp) + sp * 0.6;
    linedBlock(ops, box.x, y, box.w, box.y + box.h - y, 'Notes and thoughts', fs, sp);
    return;
  }

  if (kind === 'habit') {
    let y = heading(ops, box, 'Habit Tracker', 18 * scale);
    field(ops, fonts, box.x, y, box.w * 0.6, 'Month:', fs); y += row;
    const habits = box.w >= 5.5 * IN ? 8 : 6;
    const dayW = Math.max(0.32 * IN, fs * 2.2);
    const colW = (box.w - dayW) / habits;
    const headH = 0.75 * IN * Math.sqrt(scale);
    const rowH = (box.y + box.h - y - headH) / 31;
    const x0 = box.x, y0 = y;
    const tableH = headH + 31 * rowH;
    ops.push({ op: 'rect', x: x0, y: y0, w: box.w, h: tableH, stroke: 1 });
    ops.push({ op: 'text', x: x0 + dayW / 2, y: y0 + headH - fs * 0.5, size: fs * 0.85, align: 'center', font: 'bold', text: 'Day' });
    for (let k = 1; k <= habits; k++) {
      const xx = x0 + dayW + (k - 1) * colW;
      ops.push({ op: 'line', x1: xx, y1: y0, x2: xx, y2: y0 + tableH, w: k === 1 ? 1 : 0.5, gray: k === 1 ? 0 : 0.45 });
    }
    ops.push({ op: 'line', x1: x0, y1: y0 + headH, x2: x0 + box.w, y2: y0 + headH, w: 1 });
    const ds = Math.min(fs * 0.85, rowH * 0.62);
    for (let d = 1; d <= 31; d++) {
      const yy = y0 + headH + d * rowH;
      if (d < 31) ops.push({ op: 'line', x1: x0, y1: yy, x2: x0 + box.w, y2: yy, w: 0.4, gray: 0.55 });
      ops.push({ op: 'text', cell: true, x: x0 + dayW / 2, y: yy - rowH * 0.28, size: ds, align: 'center', text: String(d) });
    }
    return;
  }

  throw new Error(`Unknown journal page "${kind}"`);
}
