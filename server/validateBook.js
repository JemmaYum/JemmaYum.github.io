import { JOURNAL_PAGES, BOOK_SIZES } from '../src/objects/book/bookConfig.js';
import { BOOK_COVERS } from '../src/objects/book/bookCovers.js';
import { BOOK_COVER_MATERIALS } from '../src/objects/book/coverMaterials.js';
import { BOOK_PRESETS } from '../src/objects/book/bookPresets.js';
import { BOOK_PAGE_LAYOUTS } from '../src/objects/book/bookStyles.js';
const allowedPages = new Set(JOURNAL_PAGES.map((filename) => `/assets/pages/${encodeURIComponent(filename)}`));
export function validateBook(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('书本数据无效');
  const name = String(input.name ?? '').trim().slice(0, 80);
  if (!name) throw new Error('请填写书名');
  if (!BOOK_SIZES[input.size] || !BOOK_COVERS[input.cover] || !BOOK_PRESETS[input.preset]) throw new Error('无效的书本配置');
  if (!Number.isInteger(input.pageCount) || input.pageCount < 1 || input.pageCount > 64) throw new Error('页数需要在 1 到 64 之间');
  if (!Array.isArray(input.pages) || input.pages.length > input.pageCount) throw new Error('页面列表无效');
  if (input.pageMarkdown != null && (!Array.isArray(input.pageMarkdown) || input.pageMarkdown.length > input.pageCount || input.pageMarkdown.some((value) => value !== null && (typeof value !== 'string' || value.length > 20000)))) throw new Error('Markdown 页面内容无效');
  if (input.pages.some((url) => url !== null && (typeof url !== 'string' || (!url.startsWith('/assets/books/custom-pages/') && !allowedPages.has(url))))) throw new Error('页面素材路径无效');
  if (input.coverImage != null && (typeof input.coverImage !== 'string' || !input.coverImage.startsWith('/assets/books/custom-covers/'))) throw new Error('封面素材路径无效');
  if (input.coverMaterial != null && !BOOK_COVER_MATERIALS[input.coverMaterial]) throw new Error('封面材质无效');
  if (input.coverText != null && (!input.coverText || typeof input.coverText !== 'object' || Array.isArray(input.coverText) || ['title', 'subtitle'].some((key) => input.coverText[key] != null && (typeof input.coverText[key] !== 'string' || input.coverText[key].length > 120)))) throw new Error('封面文字无效');
  if (input.coverWindows != null && (!input.coverWindows || typeof input.coverWindows !== 'object' || Array.isArray(input.coverWindows) || Object.entries(input.coverWindows).some(([id, frame]) => !['window-large', 'window-square', 'window-circle'].includes(id) || !frame || typeof frame !== 'object' || ['x', 'y', 'width', 'height'].some((key) => typeof frame[key] !== 'number' || !Number.isFinite(frame[key]) || frame[key] < 0 || frame[key] > 1)))) throw new Error('封面窗口设置无效');
  if (input.ribbonColor != null && !/^#[0-9a-fA-F]{6}$/.test(input.ribbonColor)) throw new Error('绸带颜色无效');
  if (input.ribbonLength != null && (typeof input.ribbonLength !== 'number' || !Number.isFinite(input.ribbonLength) || input.ribbonLength < 0.12 || input.ribbonLength > 0.65)) throw new Error('绸带长度需要在书高的 12% 到 65% 之间');
  if (input.pageLayout != null && !BOOK_PAGE_LAYOUTS[input.pageLayout]) throw new Error('无效的内页排版');
  if (input.palette != null && (!input.palette || typeof input.palette !== 'object' || ['cover', 'paper', 'edge', 'ink'].some((key) => !/^#[0-9a-fA-F]{6}$/.test(input.palette[key] ?? '')))) throw new Error('配色必须使用有效的十六进制颜色');
  return { ...input, name };
}
