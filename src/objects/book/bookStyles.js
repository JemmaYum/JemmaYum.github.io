import { BOOK_PRESETS } from './bookPresets.js';

export const BOOK_PAGE_LAYOUTS = {
  auto: { name: '按开本自动' },
  fit: { name: '原图等比留白' },
  bleed: { name: '满版裁切' },
  spread: { name: '横向图文' },
  column: { name: '纵向图文' },
};

export function paletteFromPreset(id = 'journal') {
  const preset = BOOK_PRESETS[id] ?? BOOK_PRESETS.journal;
  return { cover: preset.cover, paper: preset.paper, edge: preset.edge, ink: preset.ink };
}

export function layoutFromPreset(id = 'journal') {
  return { journal: 'fit', dusk: 'column', blue: 'column' }[id] ?? 'fit';
}

export function resolvePageLayout(layout, aspect) {
  if (layout !== 'auto') return BOOK_PAGE_LAYOUTS[layout] ? layout : 'fit';
  if (aspect >= 0.95) return 'spread';
  if (aspect <= 0.56) return 'column';
  return 'fit';
}
