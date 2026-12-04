import { ABOUT_ME_CONTENT as data } from '../src/objects/foldout/aboutMeContent.js';

const root = document.querySelector('#pages');
const create = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};
let pageNumber = 0;
function makePage(folio) {
  const paper = create('article', 'paper');
  const inner = create('div', 'paper-inner');
  const label = create('p', 'paper-folio', folio);
  const body = create('div', 'paper-content');
  const footer = create('p', 'paper-footer', `JEMMAYUM  ·  ${String(++pageNumber).padStart(2, '0')}`);
  inner.append(label, body, footer);
  paper.append(inner);
  root.append(paper);
  return { paper, body };
}
function overflows(page) {
  return page.body.scrollHeight > page.body.clientHeight + 1;
}
function appendChecked(page, node) {
  page.body.append(node);
  if (!overflows(page)) return true;
  node.remove();
  return false;
}
function addCover() {
  const page = makePage('A PERSONAL FIELD GUIDE · 00');
  page.paper.classList.add('cover');
  page.body.append(create('p', 'cover-note', 'ABOUT ME'), create('h1', '', data.cover.title), create('p', 'cover-line', data.cover.subtitle));
  page.paper.dataset.overflow = overflows(page);
}
function addContents() {
  const page = makePage('CONTENTS');
  page.body.append(create('h2', '', 'A map of the pages'));
  const list = create('div', 'contents-list');
  for (const chapter of data.chapters) {
    const item = create('div', 'contents-entry');
    item.append(create('span', '', chapter.number), create('span', '', chapter.title), create('span', '', chapter.subtitle));
    list.append(item);
  }
  const item = create('div', 'contents-entry');
  item.append(create('span', '', '08'), create('span', '', 'Contact'), create('span', '', '联系方式'));
  list.append(item);
  page.body.append(list);
  page.paper.dataset.overflow = overflows(page);
}
function addChapter(chapter) {
  let part = 1;
  let page = makePage(`${chapter.number} / ${chapter.title}`);
  const title = () => {
    page.body.append(create('h2', '', chapter.title), create('p', 'subtitle', chapter.subtitle));
  };
  title();
  for (const section of chapter.sections) {
    if (section.heading) {
      const heading = create('h3', '', section.heading);
      if (!appendChecked(page, heading)) {
        page = makePage(`${chapter.number} / ${chapter.title} · ${++part}`);
        title();
        page.body.append(heading);
      }
    }
    for (const paragraph of section.paragraphs) {
      const text = create('p', '', paragraph);
      if (!appendChecked(page, text)) {
        page = makePage(`${chapter.number} / ${chapter.title} · ${++part}`);
        title();
        page.body.append(text);
      }
      if (overflows(page)) page.paper.dataset.overflow = 'true';
    }
  }
}
function addContact() {
  const page = makePage('08 / CONTACT');
  page.body.append(create('h2', '', 'Stay in touch'), create('p', 'contact-note', '欢迎来信，也欢迎偶尔来看看我在写些什么。'));
  const email = create('a', 'contact-email', data.contact.email);
  email.href = `mailto:${data.contact.email}`;
  page.body.append(email, create('p', 'wechat', '微信公众号 · JemmaYum'));
  page.paper.dataset.overflow = overflows(page);
}
async function render() {
  await document.fonts.ready;
  root.replaceChildren();
  pageNumber = 0;
  addCover();
  addContents();
  data.chapters.forEach(addChapter);
  addContact();
  document.querySelector('#count').textContent = `${pageNumber} FOLDS`;
}
render();
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(render, 150);
});
