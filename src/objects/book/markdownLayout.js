// One source of truth for Markdown pagination and canvas drawing.
const STYLE = { fontSize: 15, lineHeight: 1.35, paragraphGap: 3, headingGap: 9, blankGap: 8 };

function lineParts(line) {
  const heading = line.match(/^(#{1,3})\s+(.+)/);
  const text = (heading ? heading[2] : line).replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').trim();
  return { heading, text };
}

function layoutLines(ctx, source, width, height, margin, draw = false, ink = '#454744') {
  let y = margin + 18;
  const maxWidth = width - margin * 2;
  const rows = [];
  ctx.textAlign = 'left';
  ctx.fillStyle = ink;
  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const { heading, text } = lineParts(raw);
    if (!text) { y += STYLE.blankGap; continue; }
    const size = heading ? [27, 23, 19][heading[1].length - 1] : STYLE.fontSize;
    const step = size * STYLE.lineHeight;
    ctx.font = `${heading ? '600' : '400'} ${size}px Georgia, "Microsoft YaHei", serif`;
    let row = '';
    for (const character of text) {
      if (row && ctx.measureText(row + character).width > maxWidth) {
        rows.push({ text: row, y, font: ctx.font });
        y += step; row = '';
      }
      row += character;
    }
    if (row) { rows.push({ text: row, y, font: ctx.font }); y += step; }
    y += heading ? STYLE.headingGap : STYLE.paragraphGap;
  }
  if (draw) for (const row of rows) {
    if (row.y > height - margin - 20) break;
    ctx.font = row.font;
    ctx.fillText(row.text, margin, row.y);
  }
  return y <= height - margin - 20;
}

export function drawMarkdownPage(ctx, source, width, height, margin, ink) {
  layoutLines(ctx, source, width, height, margin, true, ink);
}

export function paginateMarkdown(source, canvas) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const margin = Math.max(26, Math.min(width, height) * 0.075);
  const pages = [];
  for (const section of source.replace(/\r\n?/g, '\n').split(/^---\s*$/m)) {
    let page = '';
    for (const line of section.trim().split('\n')) {
      for (const part of line.match(/.{1,28}/gu) ?? ['']) {
        const candidate = page ? `${page}\n${part}` : part;
        if (page && !layoutLines(ctx, candidate, width, height, margin)) {
          pages.push(page);
          page = part;
        } else page = candidate;
      }
    }
    if (page.trim()) pages.push(page);
  }
  return pages;
}
