import { JOURNAL_PAGES } from '../objects/book/bookConfig.js';

export function createBookPageEditor({ getBook, mount }) {
  const root = document.querySelector('#book-page-editor');
  if (!root) return { destroy() {} };
  mount?.append(root);
  const select = root.querySelector('select');
  const preview = root.querySelector('img');
  const input = root.querySelector('input[type=file]');
  const status = root.querySelector('[data-status]');
  const upload = root.querySelector('[data-upload]');
  const pages = {};
  JOURNAL_PAGES.forEach((filename, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = `第 ${String(index + 1).padStart(2, '0')} 页 · ${filename}`;
    select.append(option);
  });
  function previewPage() {
    const index = Number(select.value);
    preview.src = pages[index] ?? `/assets/pages/${encodeURIComponent(JOURNAL_PAGES[index])}`;
    status.textContent = pages[index] ? '已使用自定义素材' : '当前使用默认手帐素材';
  }
  fetch('/book-pages.json', { cache: 'no-store' }).then((response) => response.json()).then((manifest) => {
    Object.assign(pages, manifest.pages ?? {});
    previewPage();
  }).catch(() => { status.textContent = '页面配置暂时无法读取'; });
  select.addEventListener('change', previewPage);
  upload.addEventListener('click', async () => {
    const file = input.files?.[0];
    if (!file) { status.textContent = '请先选择图片'; return; }
    const index = Number(select.value);
    upload.disabled = true;
    status.textContent = '正在保存…';
    try {
      const response = await fetch(`/__book-pages?page=${index}&type=${encodeURIComponent(file.type)}`, {
        method: 'POST', headers: { 'Content-Type': file.type }, body: file,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? '保存失败');
      pages[index] = `${result.url}?v=${Date.now()}`;
      getBook()?.setPageImage(index, pages[index]);
      previewPage();
      status.textContent = `第 ${index + 1} 页已保存，重新打开仍会使用此素材`;
      input.value = '';
    } catch (error) { status.textContent = error.message; }
    finally { upload.disabled = false; }
  });
  return { destroy() { root.remove(); } };
}
