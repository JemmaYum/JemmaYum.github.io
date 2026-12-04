import { BOOK_SIZES } from '../objects/book/bookConfig.js';
import { drawPageLayout } from '../objects/book/bookAppearance.js';

export function createBookEditorPreview({ subjects, canvas, getBook, getPage, getPose, getPendingCover, getPendingPage }) {
  let imageUrl = null;
  let image = null;

  function drawPage() {
    const book = getBook();
    if (!book) return;
    const page = getPage();
    const size = BOOK_SIZES[book.size];
    canvas.height = 768;
    canvas.width = Math.round(768 * (size.width - size.spineGap / 2) / size.height);
    const url = getPendingPage()?.index === page ? getPendingPage().url : book.pages[page];
    const style = { palette: book.palette, layout: book.pageLayout, title: book.name };
    drawPageLayout(canvas, url === imageUrl ? image : null, style, page + 1, book.pageMarkdown[page]);
    if (!url) { imageUrl = null; image = null; return; }
    if (url === imageUrl) return;
    imageUrl = url;
    image = null;
    const next = new Image();
    next.onload = () => {
      if (imageUrl !== url || getPage() !== page || getBook() !== book) return;
      image = next;
      drawPageLayout(canvas, next, { palette: book.palette, layout: book.pageLayout, title: book.name }, page + 1, book.pageMarkdown[page]);
    };
    next.src = url;
  }

  function refresh() {
    const book = getBook();
    if (!book) return;
    subjects.setBookDefinition({ ...book, pages: [...book.pages] });
    if (getPendingCover()) subjects.setBookCoverPreview(getPendingCover());
    const pending = getPendingPage();
    if (pending) subjects.setBookPagePreview(pending.index, pending.url);
    subjects.setBookPreviewPose(getPose());
    subjects.setBookPreviewPage(getPage());
    drawPage();
  }

  return { drawPage, refresh, clearImage() { imageUrl = null; image = null; } };
}
