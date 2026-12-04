import { JOURNAL_PAGES } from './bookConfig.js';

export async function loadBookLibrary() {
  const catalog = await (import.meta.env.PROD ? Promise.reject(new Error('Static build')) : fetch('/api/books', { cache: 'no-store' }))
    .then((response) => response.ok ? response.json() : Promise.reject(new Error('API unavailable')))
    .catch(() => fetch('/books.json').then((response) => response.ok ? response.json() : { books: [] }));
  const legacy = await fetch('/book-pages.json', { cache: 'no-store' })
    .then((result) => result.ok ? result.json() : { pages: {} })
    .catch(() => ({ pages: {} }));
  return (catalog.books ?? []).map((book) => {
    const pages = Array.from({ length: book.pageCount }, (_, index) => book.pages?.[index] ?? null);
    if (book.legacyPages && (!book.pages || book.pages.length === 0)) {
      JOURNAL_PAGES.forEach((filename, index) => {
        if (index < pages.length) pages[index] = `/assets/pages/${encodeURIComponent(filename)}`;
      });
      Object.entries(legacy.pages ?? {}).forEach(([index, url]) => {
        if (Number(index) < pages.length) pages[Number(index)] = url;
      });
    }
    return { ...book, pages };
  });
}


