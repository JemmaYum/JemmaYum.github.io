import { ABOUT_ME_CONTENT as data } from '../src/objects/foldout/aboutMeContent.js';

const root = document.querySelector('#about');
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};
const cover = el('section', 'sheet cover');
cover.id = 'cover';
cover.append(el('p', 'folio', 'A PERSONAL FIELD GUIDE · 00'), el('p', 'cover-kicker', 'ABOUT ME'));
cover.append(el('h1', '', data.cover.title));
cover.append(el('p', 'cover-line', data.cover.subtitle));
cover.append(el('p', 'cover-foot', 'Fragments · Systems · Worlds'));
root.append(cover);

const contents = el('nav', 'contents sheet');
contents.setAttribute('aria-label', '章节目录');
contents.append(el('p', 'folio', 'CONTENTS'), el('h2', '', 'A map of the pages'));
const entries = el('div', 'contents-list');
for (const chapter of data.chapters) {
  const link = el('a', 'contents-entry');
  link.href = `#${chapter.id}`;
  link.append(el('span', 'contents-number', chapter.number), el('span', 'contents-english', chapter.title), el('span', 'contents-chinese', chapter.subtitle));
  entries.append(link);
}
const contactLink = el('a', 'contents-entry');
contactLink.append(el('span', 'contents-number', '08'), el('span', 'contents-english', 'Contact'), el('span', 'contents-chinese', '联系方式'));
contactLink.href = '#contact';
entries.append(contactLink);
contents.append(entries);
root.append(contents);

for (const chapter of data.chapters) {
  const page = el('section', `sheet chapter chapter-${chapter.layout}`);
  page.id = chapter.id;
  const head = el('header', 'chapter-head');
  head.append(el('span', 'chapter-no', chapter.number), el('p', 'chapter-overline', 'ABOUT ME / JEMMAYUM'), el('h2', '', chapter.title), el('p', 'chapter-subtitle', chapter.subtitle));
  page.append(head);
  const body = el('div', 'chapter-body');
  chapter.sections.forEach((section, index) => {
    const block = el('section', 'text-block');
    if (section.heading) block.append(el('h3', '', section.heading));
    section.paragraphs.forEach((paragraph) => block.append(el('p', '', paragraph)));
    body.append(block);
  });
  page.append(body);
  page.append(el('p', 'page-end', `${chapter.number} / 07`));
  root.append(page);
}
const contact = el('section', 'sheet contact');
contact.id = 'contact';
contact.append(el('p', 'folio', '08 / CONTACT'), el('h2', '', 'Stay in touch'));
const email = el('a', 'email', data.contact.email);
email.href = `mailto:${data.contact.email}`;
contact.append(email);
for (const social of data.contact.social.filter((item) => item.url)) {
  const link = el('a', 'social', social.name);
  link.href = social.url;
  link.rel = 'noreferrer';
  contact.append(link);
}
contact.append(el('p', 'contact-intro', '欢迎来信，也欢迎偶尔来看看我在写些什么。'));
contact.append(el('p', 'contact-wechat', '微信公众号 · JemmaYum'));
contact.append(el('p', 'contact-foot', 'JEMMAYUM · 2026'));
root.append(contact);
document.querySelector('#print').addEventListener('click', () => window.print());


