// Shared procedural appearance for every book. Individual book records supply
// size, palette, cover design, page content, and ribbon settings.
export const BOOK_BASE_APPEARANCE = {
  id: 'book-base-procedural',
  name: '程序化线装书基础外观',
  renderer: 'threejs-stitched-book',
  root: {
    position: [0.2, 3.1, 1.2],
    rotation: [-0.08, 0, -0.05],
    scale: 0.92,
  },
  materials: {
    paper: { color: '#f4f0e7', roughness: 0.94 },
    pageEdge: { color: '#e9e4d9', roughness: 1 },
    cover: { color: '#e9e5dc', roughness: 0.82, metalness: 0.015 },
  },
  files: { wovenNormal: '/assets/books/woven-cloth-normal.png' },
};
