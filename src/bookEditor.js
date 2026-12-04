import './styles.css';
import { subjects } from './main.js';
import { bookEditorApi } from './objects/book/bookEditorApi.js';
import { BOOK_SIZES } from './objects/book/bookConfig.js';
import { BOOK_COVERS } from './objects/book/bookCovers.js';
import { BOOK_COVER_MATERIALS } from './objects/book/coverMaterials.js';
import { BOOK_PRESETS } from './objects/book/bookPresets.js';
import { BOOK_PAGE_LAYOUTS, paletteFromPreset, layoutFromPreset } from './objects/book/bookStyles.js';
import { createBookEditorPreview } from './ui/createBookEditorPreview.js';
import { getWindowSettings, WINDOW_COVERS } from './objects/book/coverLayouts.js';
import { openPdf } from './objects/book/pdfImport.js';
import { createBookColorPicker } from './ui/createBookColorPicker.js';

const elements = Object.fromEntries(['book', 'new', 'name', 'size', 'cover', 'cover-title', 'cover-subtitle', 'cover-material', 'color-targets', 'color-title', 'color-current', 'color-hex', 'hue-ring', 'hue-cursor', 'sv-square', 'sv-cursor', 'window-controls', 'window-x', 'window-y', 'window-width', 'window-height', 'window-x-value', 'window-y-value', 'window-width-value', 'window-height-value', 'page-layout', 'pages', 'add', 'image', 'page-canvas', 'page-number', 'upload', 'upload-button', 'batch-upload', 'batch-upload-button', 'pdf-upload', 'pdf-upload-button', 'save', 'publish', 'status', 'cover-image', 'cover-upload', 'cover-upload-button', 'cover-clear', 'ribbon-color', 'ribbon-length', 'ribbon-value', 'palette-cover', 'palette-paper', 'palette-edge', 'palette-ink']
  .map((key) => [key, document.querySelector(`#library-${key}`)]));
let books = [];
let current = null;
let selectedPage = 0;
let previewPose = 'cover';
let pendingCoverUrl = null;
let pendingPageUrl = null;
let pendingPageIndex = -1;
let writable = false;

function releaseCoverPreview() {
  if (pendingCoverUrl) URL.revokeObjectURL(pendingCoverUrl);
  pendingCoverUrl = null;
}
function releasePagePreview(clearInput = true) {
  if (pendingPageUrl) URL.revokeObjectURL(pendingPageUrl);
  pendingPageUrl = null;
  pendingPageIndex = -1;
  if (clearInput) elements.upload.value = '';
}
function selectedPageUrl() {
  return pendingPageIndex === selectedPage ? pendingPageUrl : current.pages[selectedPage];
}
function fillOptions(select, entries) {
  for (const [id, item] of Object.entries(entries)) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = item.name;
    select.append(option);
  }
}
fillOptions(elements.size, BOOK_SIZES);
fillOptions(elements.cover, BOOK_COVERS);
fillOptions(elements['cover-material'], BOOK_COVER_MATERIALS);
fillOptions(elements['page-layout'], BOOK_PAGE_LAYOUTS);
const colorPicker = createBookColorPicker({ elements });
const preview = createBookEditorPreview({
  subjects, canvas: elements['page-canvas'], getBook: () => current,
  getPage: () => selectedPage, getPose: () => previewPose,
  getPendingCover: () => pendingCoverUrl,
  getPendingPage: () => pendingPageUrl ? { index: pendingPageIndex, url: pendingPageUrl } : null,
});

function showStatus(message) { elements.status.textContent = message; }
function draftFromForm() {
  if (!current) return;
  current.name = elements.name.value.trim();
  current.size = elements.size.value;
  current.cover = elements.cover.value;
  current.coverText = { title: elements['cover-title'].value.trim(), subtitle: elements['cover-subtitle'].value.trim() };
  current.coverMaterial = elements['cover-material'].value;
  current.pageLayout = elements['page-layout'].value;
  current.palette = Object.fromEntries(['cover', 'paper', 'edge', 'ink']
    .map((key) => [key, elements[`palette-${key}`].value]));
  current.ribbonColor = elements['ribbon-color'].value;
  current.ribbonLength = Number(elements['ribbon-length'].value);
  current.pageCount = current.pages.length;
}
function refreshBookSelect() {
  elements.book.replaceChildren();
  if (!current?.id) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = '未保存的新书';
    elements.book.append(option);
  }
  books.forEach((book) => {
    const option = document.createElement('option');
    option.value = book.id;
    option.textContent = book.name;
    elements.book.append(option);
  });
  if (current?.id) elements.book.value = current.id;
}
function previewBook() {
  if (!current) return;
  draftFromForm();
  preview.refresh();
}
function drawSelectedPagePreview() {
  preview.drawPage();
}
function showSelectedPage() {
  const url = selectedPageUrl();
  elements['page-number'].textContent = `${selectedPage + 1} / ${current.pages.length}`;
  elements.image.src = url || '';
  elements.image.style.visibility = url ? 'visible' : 'hidden';
  drawSelectedPagePreview();
}
function showCoverImage() {
  const imageUrl = pendingCoverUrl || current.coverImage;
  elements['cover-image'].src = imageUrl || '';
  elements['cover-image'].style.visibility = imageUrl ? 'visible' : 'hidden';
}
function showWindowControls() {
  const id = elements.cover.value;
  elements['window-controls'].hidden = !WINDOW_COVERS.has(id);
  if (!WINDOW_COVERS.has(id)) return;
  const frame = getWindowSettings(id, current.coverWindows[id]);
  elements['window-x'].max = Math.round((1 - frame.width) * 100);
  elements['window-y'].max = Math.round((1 - frame.height) * 100);
  for (const key of ['x', 'y', 'width', 'height']) {
    const value = Math.round(frame[key] * 100);
    elements[`window-${key}`].value = value;
    elements[`window-${key}-value`].textContent = `${value}%`;
  }
  elements['window-height'].disabled = id !== 'window-large';
}
function renderPages() {
  elements.pages.replaceChildren();
  current.pages.forEach((url, index) => {
    const row = document.createElement('div');
    row.className = `library-page${index === selectedPage ? ' selected' : ''}`;
    row.draggable = writable;
    row.addEventListener('dragstart', (event) => {
      event.dataTransfer.setData('text/plain', String(index));
      event.dataTransfer.effectAllowed = 'move';
    });
    row.addEventListener('dragover', (event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; });
    row.addEventListener('drop', (event) => {
      event.preventDefault();
      const from = Number(event.dataTransfer.getData('text/plain'));
      if (!Number.isInteger(from) || from < 0 || from >= current.pages.length || from === index) return;
      releasePagePreview();
      const [image] = current.pages.splice(from, 1);
      const [markdown] = current.pageMarkdown.splice(from, 1);
      current.pages.splice(index, 0, image);
      current.pageMarkdown.splice(index, 0, markdown);
      selectedPage = index;
      renderPages(); previewBook();
      showStatus('页面顺序已调整，点击“保存这本书”后生效');
    });
    const choose = document.createElement('button');
    choose.type = 'button';
    const thumbnail = document.createElement('span');
    thumbnail.className = 'page-thumbnail';
    if (url) thumbnail.style.backgroundImage = `url("${url.replaceAll('"', '%22')}")`;
    else if (current.pageMarkdown[index]) thumbnail.textContent = 'MD';
    const caption = document.createElement('span');
    caption.textContent = `${String(index + 1).padStart(2, '0')}  ${current.pageMarkdown[index] ? '文字页' : url ? '图片页' : '空白页'}`;
    choose.append(thumbnail, caption);
    choose.addEventListener('click', () => {
      const hadPendingPage = selectedPage !== index && Boolean(pendingPageUrl);
      if (selectedPage !== index) releasePagePreview();
      selectedPage = index;
      previewPose = 'pages';
      if (hadPendingPage) previewBook();
      else {
        subjects.setBookPreviewPose(previewPose);
        subjects.setBookPreviewPage(index);
      }
      renderPages();
    });
    row.append(choose);
    for (const [label, delta] of [['↑', -1], ['↓', 1]]) {
      const move = document.createElement('button');
      move.type = 'button';
      move.textContent = label;
      move.disabled = !writable || index + delta < 0 || index + delta >= current.pages.length;
      move.addEventListener('click', () => {
        releasePagePreview();
        [current.pages[index], current.pages[index + delta]] = [current.pages[index + delta], current.pages[index]];
        [current.pageMarkdown[index], current.pageMarkdown[index + delta]] = [current.pageMarkdown[index + delta], current.pageMarkdown[index]];
        selectedPage = index + delta;
        renderPages(); previewBook();
      });
      row.append(move);
    }
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.title = '移除这一页';
    remove.disabled = !writable || current.pages.length === 1;
    remove.addEventListener('click', () => {
      releasePagePreview();
      current.pages.splice(index, 1);
      current.pageMarkdown.splice(index, 1);
      selectedPage = Math.min(selectedPage, current.pages.length - 1);
      renderPages(); previewBook();
    });
    row.append(remove);
    elements.pages.append(row);
  });
  showSelectedPage();
}
function showBook(book) {
  releaseCoverPreview();
  releasePagePreview();
  preview.clearImage();
  current = { ...book, pages: [...book.pages], pageMarkdown: Array.from({ length: book.pages.length }, (_, index) => book.pageMarkdown?.[index] ?? null),
    coverWindows: { ...book.coverWindows },
    coverText: { ...book.coverText },
    pageLayout: book.pageLayout ?? layoutFromPreset(book.preset),
    palette: { ...paletteFromPreset(book.preset), ...book.palette },
    ribbonColor: book.ribbonColor ?? BOOK_PRESETS[book.preset].ribbon,
    ribbonLength: book.ribbonLength ?? 1.22 / 3.72 };
  selectedPage = 0;
  elements.name.value = current.name;
  elements.size.value = current.size;
  elements.cover.value = current.cover;
  elements['cover-title'].value = current.coverText.title ?? '';
  elements['cover-subtitle'].value = current.coverText.subtitle ?? '';
  elements['cover-title'].placeholder = current.id === 'original-journal' ? '默认：OMNIA' : `默认：${current.name}`;
  elements['cover-subtitle'].placeholder = current.id === 'original-journal' ? '默认：wonders by jemmayum' : '默认：A BOOK OF SMALL WONDERS';
  elements['cover-material'].value = current.coverMaterial ?? 'smooth';
  showWindowControls();
  elements['page-layout'].value = current.pageLayout;
  for (const key of ['cover', 'paper', 'edge', 'ink']) elements[`palette-${key}`].value = current.palette[key];
  elements['cover-upload'].value = '';
  elements['ribbon-color'].value = current.ribbonColor;
  colorPicker.sync();
  elements['ribbon-length'].value = current.ribbonLength;
  elements['ribbon-value'].textContent = `${Math.round(current.ribbonLength * 100)}% 书高`;
  refreshBookSelect();
  renderPages();
  showCoverImage();
  previewBook();
  showStatus(`${current.name} · ${current.pages.length} 页`);
}
async function saveBook() {
  draftFromForm();
  if (!current.name) throw new Error('请先填写书名');
  const saved = { ...await bookEditorApi.save(current), pages: [...current.pages] };
  current = saved;
  books = books.filter((book) => book.id !== saved.id).concat(saved);
  refreshBookSelect();
  showStatus(`已保存「${saved.name}」，展示页现在可以选择这本书`);
  return saved;
}

elements.book.addEventListener('change', () => {
  const book = books.find((item) => item.id === elements.book.value);
  if (book) showBook(book);
});
elements.new.addEventListener('click', () => showBook({ name: '新书', size: 'standard', cover: 'perforated', preset: 'journal', pageLayout: 'auto', palette: paletteFromPreset('journal'), pageCount: 1, pages: [null], pageMarkdown: [null] }));
document.querySelector('#library-view-cover').addEventListener('click', () => {
  previewPose = 'cover'; subjects.setBookPreviewPose(previewPose);
});
document.querySelector('#library-view-pages').addEventListener('click', () => {
  previewPose = 'pages'; subjects.setBookPreviewPose(previewPose);
});
for (const key of ['name', 'size']) elements[key].addEventListener('change', previewBook);
elements.name.addEventListener('input', () => {
  if (current?.id !== 'original-journal') elements['cover-title'].placeholder = `默认：${elements.name.value.trim() || '书名'}`;
});
elements['page-layout'].addEventListener('change', () => {
  current.pageLayout = elements['page-layout'].value;
  previewPose = 'pages';
  subjects.setBookPreviewPose(previewPose);
  subjects.setBookPageLayout(current.pageLayout);
  drawSelectedPagePreview();
});
let paletteFrame = null;
for (const key of ['cover', 'paper', 'edge', 'ink']) {
  elements[`palette-${key}`].addEventListener('input', () => {
    current.palette[key] = elements[`palette-${key}`].value;
    if (paletteFrame !== null) return;
    paletteFrame = requestAnimationFrame(() => {
      paletteFrame = null;
      subjects.setBookPalette(current.palette);
      drawSelectedPagePreview();
    });
  });
}
elements['ribbon-color'].addEventListener('input', () => {
  current.ribbonColor = elements['ribbon-color'].value;
  previewPose = 'pages';
  subjects.setBookPreviewPose(previewPose);
  subjects.setBookRibbonColor(current.ribbonColor);
});
elements['ribbon-length'].addEventListener('input', () => {
  current.ribbonLength = Number(elements['ribbon-length'].value);
  elements['ribbon-value'].textContent = `${Math.round(current.ribbonLength * 100)}% 书高`;
  previewPose = 'pages';
  subjects.setBookPreviewPose(previewPose);
  subjects.setBookRibbonLength(current.ribbonLength);
});
elements.cover.addEventListener('change', () => {
  showWindowControls();
  showCoverImage();
  previewBook();
});
for (const key of ['title', 'subtitle']) {
  elements[`cover-${key}`].addEventListener('input', () => {
    current.coverText = {
      title: elements['cover-title'].value.trim(),
      subtitle: elements['cover-subtitle'].value.trim(),
    };
    previewPose = 'cover';
    subjects.setBookPreviewPose(previewPose);
    subjects.setBookCoverText(current.coverText);
  });
}
elements['cover-material'].addEventListener('change', () => {
  current.coverMaterial = elements['cover-material'].value;
  subjects.setBookCoverMaterial(current.coverMaterial);
  showStatus('封面材质已在预览中更新，点击“保存这本书”后生效');
});
for (const key of ['x', 'y', 'width', 'height']) {
  elements[`window-${key}`].addEventListener('input', () => {
    const id = elements.cover.value;
    const frame = getWindowSettings(id, {
      x: Number(elements['window-x'].value) / 100,
      y: Number(elements['window-y'].value) / 100,
      width: Number(elements['window-width'].value) / 100,
      height: Number(elements['window-height'].value) / 100,
    });
    current.coverWindows[id] = frame;
    showWindowControls();
    subjects.setBookCoverWindows(current.coverWindows);
    showStatus('窗口已在预览中更新，点击“保存这本书”后生效');
  });
}
elements['cover-clear'].addEventListener('click', () => {
  releaseCoverPreview();
  current.coverImage = null;
  showCoverImage(); previewBook();
  showStatus('已改用程序化封面，点击“保存这本书”后生效');
});
elements['cover-upload'].addEventListener('change', () => {
  releaseCoverPreview();
  const file = elements['cover-upload'].files?.[0];
  if (!file) { showCoverImage(); return; }
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    showStatus('请选择 10 MB 以内的 PNG、JPEG 或 WebP 图片');
    return;
  }
  pendingCoverUrl = URL.createObjectURL(file);
  showCoverImage();
  previewPose = 'cover';
  subjects.setBookCoverPreview(pendingCoverUrl);
  showStatus('已在三维书本上预览；点击“保存封面图片”后才会写入这本书');
});
elements['cover-upload-button'].addEventListener('click', async () => {
  const file = elements['cover-upload'].files?.[0];
  if (!file) { showStatus('请先选择封面图片'); return; }
  elements['cover-upload-button'].disabled = true;
  try {
    await saveBook();
    current.coverImage = await bookEditorApi.uploadCover(current.id, file);
    books = books.map((book) => book.id === current.id ? { ...current } : book);
    releaseCoverPreview();
    elements['cover-upload'].value = '';
    showCoverImage();
    subjects.setBookCoverPreview(current.coverImage);
    showStatus(`封面图片已保存到「${current.name}」`);
  } catch (error) { showStatus(error.message); }
  finally { elements['cover-upload-button'].disabled = false; }
});
elements.add.addEventListener('click', () => {
  if (current.pages.length >= 64) { showStatus('最多支持 64 页'); return; }
  releasePagePreview();
  current.pages.push(null);
  current.pageMarkdown.push(null);
  selectedPage = current.pages.length - 1;
  renderPages(); previewBook();
});
document.querySelector('#library-clear').addEventListener('click', () => {
  releasePagePreview();
  current.pages[selectedPage] = null;
  current.pageMarkdown[selectedPage] = null;
  renderPages(); previewBook();
  showStatus('已清空此页，点击“保存这本书”后生效');
});
elements.upload.addEventListener('change', () => {
  const file = elements.upload.files?.[0];
  releasePagePreview(false);
  if (!file) { showSelectedPage(); return; }
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    showStatus('请选择 10 MB 以内的 PNG、JPEG 或 WebP 图片');
    elements.upload.value = '';
    return;
  }
  pendingPageUrl = URL.createObjectURL(file);
  pendingPageIndex = selectedPage;
  previewPose = 'pages';
  subjects.setBookPreviewPose(previewPose);
  subjects.setBookPagePreview(selectedPage, pendingPageUrl);
  subjects.setBookPreviewPage(selectedPage);
  showSelectedPage();
  showStatus(`第 ${selectedPage + 1} 页已预览；点击“上传图片”后才会保存`);
});
elements.save.addEventListener('click', async () => {
  elements.save.disabled = true;
  try { await saveBook(); } catch (error) { showStatus(error.message); }
  finally { elements.save.disabled = false; }
});
elements.publish.addEventListener('click', async () => {
  if (pendingCoverUrl || pendingPageUrl) {
    showStatus('请先保存正在预览的封面或内页图片，再发布固定版本');
    return;
  }
  elements.publish.disabled = true;
  try {
    const saved = await saveBook();
    const version = await bookEditorApi.publish(saved.id);
    showStatus(`「${saved.name}」已发布固定版本 v${version.version}，内容与图片副本已锁定`);
  } catch (error) { showStatus(error.message); }
  finally { elements.publish.disabled = false; }
});
elements['upload-button'].addEventListener('click', async () => {
  const file = elements.upload.files?.[0];
  if (!file) { showStatus('请先选择图片'); return; }
  elements['upload-button'].disabled = true;
  try {
    await saveBook();
    current.pages[selectedPage] = await bookEditorApi.uploadPage(current.id, selectedPage, file);
    current.pageMarkdown[selectedPage] = null;
    books = books.map((book) => book.id === current.id ? { ...current, pages: [...current.pages] } : book);
    releasePagePreview();
    renderPages(); previewBook();
    showStatus(`第 ${selectedPage + 1} 页图片已保存到「${current.name}」`);
  } catch (error) { showStatus(error.message); }
  finally { elements['upload-button'].disabled = false; }
});
elements['batch-upload-button'].addEventListener('click', async () => {
  const files = [...(elements['batch-upload'].files ?? [])]
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (!files.length) { showStatus('请先选择多张图片'); return; }
  if (files.some((file) => !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)) {
    showStatus('每张图片需为 10 MB 以内的 PNG、JPEG 或 WebP'); return;
  }
  const emptyPages = current.pages.length === 1 && !current.pages[0] && !current.pageMarkdown[0] ? 1 : 0;
  if (current.pages.length - emptyPages + files.length > 64) { showStatus('一本书最多支持 64 页'); return; }
  const firstPage = emptyPages ? 0 : current.pages.length;
  const additionalPages = files.length - emptyPages;
  current.pages.push(...Array(additionalPages).fill(null));
  current.pageMarkdown.push(...Array(additionalPages).fill(null));
  elements['batch-upload-button'].disabled = true;
  try {
    await saveBook();
    for (const [offset, file] of files.entries()) {
      const page = firstPage + offset;
      showStatus(`正在导入第 ${offset + 1} / ${files.length} 张：${file.name}`);
      current.pages[page] = await bookEditorApi.uploadPage(current.id, page, file, `第 ${offset + 1} 张图片导入失败`);
      current.pageMarkdown[page] = null;
    }
    books = books.map((book) => book.id === current.id ? { ...current, pages: [...current.pages] } : book);
    selectedPage = firstPage;
    elements['batch-upload'].value = '';
    renderPages(); previewBook();
    showStatus(`已将 ${files.length} 张图片按文件名顺序加入「${current.name}」`);
  } catch (error) {
    renderPages(); previewBook();
    showStatus(error.message);
  } finally { elements['batch-upload-button'].disabled = false; }
});
elements['pdf-upload-button'].addEventListener('click', async () => {
  const file = elements['pdf-upload'].files?.[0];
  if (!file) { showStatus('请先选择 PDF 文件'); return; }
  if (!file.name.toLowerCase().endsWith('.pdf')) { showStatus('请选择 PDF 文件'); return; }
  elements['pdf-upload-button'].disabled = true;
  let pdf;
  let uploaded = 0;
  try {
    pdf = await openPdf(file);
    const replaceBlank = current.pages.length === 1 && !current.pages[0] && !current.pageMarkdown[0];
    if (current.pages.length - Number(replaceBlank) + pdf.pageCount > 64) throw new Error(`PDF 有 ${pdf.pageCount} 页，导入后会超过每本书 64 页的上限`);
    const firstPage = replaceBlank ? 0 : current.pages.length;
    const additional = pdf.pageCount - Number(replaceBlank);
    current.pages.push(...Array(additional).fill(null));
    current.pageMarkdown.push(...Array(additional).fill(null));
    await saveBook();
    for (let number = 1; number <= pdf.pageCount; number++) {
      const page = firstPage + number - 1;
      showStatus(`正在导入 PDF 第 ${number} / ${pdf.pageCount} 页`);
      const image = await pdf.renderPage(number);
      current.pages[page] = await bookEditorApi.uploadPage(current.id, page, image, `PDF 第 ${number} 页上传失败`);
      current.pageMarkdown[page] = null;
      uploaded++;
    }
    selectedPage = firstPage;
    elements['pdf-upload'].value = '';
    showStatus(`已将 PDF 的 ${uploaded} 页导入「${current.name}」`);
  } catch (error) {
    showStatus(`${error.message}${uploaded ? `；已保存前 ${uploaded} 页` : ''}`);
  } finally {
    pdf?.close();
    books = books.map((book) => book.id === current.id ? { ...current, pages: [...current.pages], pageMarkdown: [...current.pageMarkdown] } : book);
    renderPages(); previewBook();
    elements['pdf-upload-button'].disabled = false;
  }
});

function setReadOnly() {
  document.querySelector('.book-color-workspace').classList.add('read-only');
  for (const key of ['new', 'name', 'size', 'cover', 'cover-title', 'cover-subtitle', 'cover-material', 'window-x', 'window-y', 'window-width', 'window-height', 'page-layout', 'add', 'upload', 'upload-button', 'batch-upload', 'batch-upload-button', 'pdf-upload', 'pdf-upload-button', 'save', 'publish', 'cover-upload', 'cover-upload-button', 'cover-clear', 'ribbon-color', 'ribbon-length', 'palette-cover', 'palette-paper', 'palette-edge', 'palette-ink']) elements[key].disabled = true;
  document.querySelector('#library-clear').disabled = true;
}
Promise.all([bookEditorApi.list(), bookEditorApi.canEdit()]).then(([loaded, canEdit]) => {
  writable = canEdit;
  books = loaded;
  const requested = new URLSearchParams(location.search).get('book');
  showBook(books.find((book) => book.id === requested) ?? books[0]);
  if (!writable) {
    setReadOnly();
    showStatus('书库 API 未连接：当前仅可浏览已保存快照。请启动 npm run api 后刷新，再上传内页。');
  }
}).catch((error) => showStatus(error.message));
