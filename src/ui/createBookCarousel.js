export function createBookCarousel({ element, loadBooks, selectBook }) {
  const ring = element.querySelector('.book-dial-ring');
  const title = element.querySelector('.book-dial-title');
  const count = element.querySelector('.book-dial-count');
  const center = element.querySelector('.book-dial-center');
  let books = [];
  let index = 0;
  let angle = 0;
  let pointerStart = null;

  function render() {
    ring.replaceChildren();
    books.forEach((book, position) => {
      const mark = document.createElement('span');
      mark.className = 'book-dial-mark';
      mark.style.setProperty('--mark-angle', `${position * 360 / books.length}deg`);
      mark.title = book.name;
      ring.append(mark);
    });
    ring.style.setProperty('--dial-angle', `${angle}deg`);
    title.textContent = books[index]?.name ?? '暂无书本';
    count.textContent = books.length ? `${String(index + 1).padStart(2, '0')} / ${String(books.length).padStart(2, '0')}` : '00 / 00';
    center.disabled = !books.length;
  }
  function select(next, activate = true) {
    if (!books.length) return;
    index = (next % books.length + books.length) % books.length;
    angle = -index * 360 / books.length;
    render();
    if (activate) {
      const book = books[index];
      const apply = () => {
        if (books[index]?.id !== book.id) return;
        if (selectBook(book) === false) window.setTimeout(apply, 320);
      };
      apply();
    }
  }
  function refresh() {
    const selectedId = books[index]?.id;
    return loadBooks().then((loaded) => {
      books = loaded;
      index = Math.max(0, books.findIndex((book) => book.id === selectedId));
      angle = books.length ? -index * 360 / books.length : 0;
      render();
    }).catch((error) => { console.warn('[books] 书单加载失败', error); render(); });
  }
  element.addEventListener('wheel', (event) => {
    if (!books.length) return;
    event.preventDefault();
    select(index + (event.deltaY > 0 ? 1 : -1));
  }, { passive: false });
  element.addEventListener('pointerdown', (event) => {
    if (!books.length) return;
    pointerStart = { x: event.clientX, angle };
    element.setPointerCapture(event.pointerId);
  });
  element.addEventListener('pointermove', (event) => {
    if (!pointerStart || !books.length) return;
    angle = pointerStart.angle + (event.clientX - pointerStart.x) * 0.85;
    ring.style.setProperty('--dial-angle', `${angle}deg`);
  });
  function finish(event) {
    if (!pointerStart || !books.length) return;
    const moved = event.clientX - pointerStart.x;
    pointerStart = null;
    if (Math.abs(moved) > 18 && books.length > 1) select(index + (moved < 0 ? 1 : -1));
    else { angle = -index * 360 / books.length; render(); }
  }
  element.addEventListener('pointerup', finish);
  element.addEventListener('pointercancel', finish);
  element.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); select(index + 1); }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); select(index - 1); }
  });
  center.addEventListener('click', () => { if (books[index]) selectBook(books[index]); });
  render();
  refresh();
  window.addEventListener('focus', refresh);
  return { refresh };
}

