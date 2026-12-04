const FONT = '"Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", serif';

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const char of text) {
    if (char === '\n') { lines.push(line); line = ''; continue; }
    const next = line + char;
    if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = char; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export function drawFoldoutPanels(ctx, canvas, content, base) {
  const count = content.panels?.length ?? base.panel.count;
  const panelHeight = base.canvas.height / count;
  const width = canvas.width;
  const inset = width * 0.105;
  ctx.fillStyle = '#f3eee4'; ctx.fillRect(0, 0, width, canvas.height);
  ctx.textBaseline = 'alphabetic';
  for (let i = 0; i < count; i++) {
    const panel = content.panels[i] ?? {};
    const top = i * panelHeight;
    const isCover = panel.kind === 'cover';
    const isContact = panel.kind === 'contact';
    ctx.save();
    ctx.fillStyle = '#a37d5e'; ctx.font = `500 ${Math.round(width * 0.021)}px ${FONT}`;
    ctx.fillText(isCover ? 'A PERSONAL FIELD GUIDE' : `${String(i + 1).padStart(2, '0')}  /  ${String(count).padStart(2, '0')}`, inset, top + panelHeight * 0.16);
    if (isCover) {
      ctx.fillStyle = '#263c34'; ctx.font = `500 ${Math.round(width * 0.086)}px Georgia, ${FONT}`;
      ctx.fillText(panel.title ?? 'JEMMAYUM', inset, top + panelHeight * 0.4, width - inset * 2);
      ctx.fillStyle = '#46564d'; ctx.font = `400 ${Math.round(width * 0.028)}px ${FONT}`;
      const coverLines = wrapText(ctx, panel.body ?? '', width - inset * 2);
      coverLines.slice(0, 5).forEach((line, row) => ctx.fillText(line, inset, top + panelHeight * 0.53 + row * width * 0.045));
    } else {
      ctx.fillStyle = '#253a33'; ctx.font = `500 ${Math.round(width * (isContact ? 0.046 : 0.043))}px ${FONT}`;
      const titleLines = wrapText(ctx, panel.title ?? '', width - inset * 2);
      titleLines.slice(0, 2).forEach((line, row) => ctx.fillText(line, inset, top + panelHeight * 0.29 + row * width * 0.052));
      const subtitle = panel.subtitle ?? '';
      if (subtitle) {
        ctx.fillStyle = '#8b755f'; ctx.font = `400 ${Math.round(width * 0.024)}px ${FONT}`;
        ctx.fillText(subtitle, inset, top + panelHeight * 0.39, width - inset * 2);
      }
      const body = panel.body ?? '';
      if (isContact) {
        ctx.fillStyle = '#30473e'; ctx.font = `400 ${Math.round(width * 0.031)}px ${FONT}`;
        wrapText(ctx, body, width - inset * 2).slice(0, 4).forEach((line, row) => ctx.fillText(line, inset, top + panelHeight * (0.52 + row * 0.07)));
      } else {
        ctx.fillStyle = '#7e9b8a'; ctx.fillRect(inset, top + panelHeight * 0.46, width * 0.16, 2);
        ctx.fillStyle = '#4b574f'; ctx.font = `400 ${Math.round(width * 0.023)}px ${FONT}`;
        const lines = wrapText(ctx, body, width - inset * 2);
        const lineHeight = width * 0.033;
        const maxLines = Math.floor(panelHeight * 0.48 / lineHeight);
        lines.slice(0, maxLines).forEach((line, row) => ctx.fillText(line, inset, top + panelHeight * 0.54 + row * lineHeight));
      }
    }
    ctx.restore();
    ctx.strokeStyle = '#d9d0c2'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(inset, top + panelHeight - 1); ctx.lineTo(width - inset, top + panelHeight - 1); ctx.stroke();
  }
}
