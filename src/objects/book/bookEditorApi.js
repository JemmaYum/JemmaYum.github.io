import { loadBookLibrary } from './bookLibrary.js';

async function readResponse(response, fallback) {
  const body = await response.text();
  let result;
  try { result = body ? JSON.parse(body) : null; }
  catch { throw new Error(`${fallback}：服务器返回了无效数据，请刷新页面后重试`); }
  if (!response.ok) throw new Error(result?.error ?? `${fallback}（HTTP ${response.status}）`);
  if (!result) throw new Error(`${fallback}：服务器没有返回数据，请刷新页面后重试`);
  return result;
}

export const bookEditorApi = {
  list: loadBookLibrary,
  async canEdit() {
    try {
      const response = await fetch('/api/books', { cache: 'no-store' });
      return response.ok && response.headers.get('content-type')?.includes('application/json');
    } catch { return false; }
  },
  async save(book) {
    const response = await fetch('/api/books', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(book),
    });
    return (await readResponse(response, '保存失败')).book;
  },
  async publish(bookId) {
    const response = await fetch(`/api/books/${encodeURIComponent(bookId)}/publish`, { method: 'POST' });
    return (await readResponse(response, '发布失败')).version;
  },
  async uploadCover(bookId, file) {
    const response = await fetch(`/api/book-cover?book=${encodeURIComponent(bookId)}`, {
      method: 'POST', headers: { 'Content-Type': file.type }, body: file,
    });
    return (await readResponse(response, '封面上传失败')).url;
  },
  async uploadPage(bookId, page, file, fallback = '上传失败') {
    const response = await fetch(`/api/book-page?book=${encodeURIComponent(bookId)}&page=${page}`, {
      method: 'POST', headers: { 'Content-Type': file.type }, body: file,
    });
    return (await readResponse(response, fallback)).url;
  },
};
