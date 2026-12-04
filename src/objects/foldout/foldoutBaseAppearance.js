// Shared foldout structure and appearance. Panel copy lives in foldoutContent.js.
export const FOLDOUT_BASE_APPEARANCE = {
  id: 'foldout-base-procedural',
  name: '程序化风琴折页基础外观',
  renderer: 'threejs-accordion-foldout',
  panel: { count: 8, length: 1.15, width: 2.55, rows: 16 },
  canvas: { width: 1024, height: 4096, panelHeight: 512 },
  materials: { paper: '#f4eee1', edge: '#c8bbaa', roughness: 0.94 },
  typography: { number: '#a27e61', title: '#31443c', body: '#31443c' },
  accentColors: ['#becbc2', '#cbbda8', '#b6c5c0'],
  motion: { entranceDuration: 5.2, exitDuration: 2.45 },
};
