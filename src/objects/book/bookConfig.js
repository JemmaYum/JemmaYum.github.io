// width 是单页宽度；展开时两页并排，合拢时封面比例约为 2:3。
// 明确到文件名，兼容相同编号下同时存在 JPG 与 PNG 的情况。
export const JOURNAL_PAGES = [
  'shouzhang001.png', 'shouzhang (2).jpg', 'shouzhang (8).png', 'shouzhang (9).png',
  'shouzhang (11).png', 'shouzhang (14).png', 'shouzhang (18).png', 'shouzhang (19).png',
  'shouzhang (20).png', 'shouzhang (21).png', 'shouzhang (23).png', 'shouzhang (24).png',
  'shouzhang (25).png', 'shouzhang (28).png', 'shouzhang (29).png', 'shouzhang (30).png',
  'shouzhang (31).png', 'shouzhang (33).png', 'shouzhang (35).png', 'shouzhang (38).png',
  'shouzhang (39).png', 'shouzhang (41).png', 'shouzhang (42).png', 'shouzhang (43).png',
  'shouzhang (47).png', 'shouzhang (48).png', 'shouzhang (49).png', 'shouzhang (50).png',
  'shouzhang (53).png', 'shouzhang (56).png', 'shouzhang (58).png', 'shouzhang (70).png',
];
// 尺寸规格只描述书本几何比例；翻页和动作仍使用同一套逻辑。
export const BOOK_SIZES = {
  standard: { name: '标准手帐', width: 2.42, height: 3.72, pageCount: JOURNAL_PAGES.length, spineGap: 0.1, thickness: 0.0028, layerStep: 0.0038 },
  large: { name: '横向大开本 · 1.21:1', width: 3.5, height: 2.9, pageCount: JOURNAL_PAGES.length, spineGap: 0.13, thickness: 0.0032, layerStep: 0.0042 },
  pocket: { name: '窄长袖珍本 · 0.47:1', width: 1.55, height: 3.3, pageCount: JOURNAL_PAGES.length, spineGap: 0.075, thickness: 0.0022, layerStep: 0.003 },
};

export function getBookDimensions(size = 'standard') {
  const selected = BOOK_SIZES[size] ?? BOOK_SIZES.standard;
  const { name, ...dimensions } = selected;
  return { ...dimensions, size, widthScale: dimensions.width / BOOK_SIZES.standard.width, heightScale: dimensions.height / BOOK_SIZES.standard.height };
}

// 保留默认规格导出，供现有测试页和工具继续使用。
export const BOOK = { width: BOOK_SIZES.standard.width, height: BOOK_SIZES.standard.height, pageCount: BOOK_SIZES.standard.pageCount };
export const BOOK_PAGE = {
  thickness: BOOK_SIZES.standard.thickness,
  layerStep: BOOK_SIZES.standard.layerStep,
  spineGap: BOOK_SIZES.standard.spineGap,
  baseZ: -0.02,
};

