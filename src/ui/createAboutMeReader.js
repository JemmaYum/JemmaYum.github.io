import { ABOUT_ME_CONTENT } from '../objects/foldout/aboutMeContent.js';

export function createAboutMeReader() {
  const root = document.createElement('section');
  root.className = 'about-reader';
  root.hidden = true;
  root.setAttribute('aria-label', 'About Me 平面阅读模式');
  root.innerHTML = '<div class="about-reader-toolbar"><span class="about-reader-mark">J · FIELD NOTES</span><div class="about-reader-actions"><a href="/about-preview">返回三维折页 ↗</a><button type="button" aria-label="关闭阅读模式">返回场景 ×</button></div></div><div class="about-reader-layout"><aside class="about-reader-index" aria-label="章节目录"></aside><article class="about-reader-content"></article></div>';
  const index = root.querySelector('.about-reader-index');
  const content = root.querySelector('.about-reader-content');
  const navItems = [{ id: 'cover', number: '00', title: 'JEMMAYUM' }, ...ABOUT_ME_CONTENT.chapters, { id: 'contact', number: '✳', title: 'Contact' }];
  navItems.forEach((item) => {
    const link = document.createElement('a');
    link.href = `#about-${item.id}`;
    link.textContent = `${item.number}  ${item.title}`;
    index.append(link);
  });
  function appendParagraphs(container, paragraphs) {
    paragraphs.forEach((copy) => { const p = document.createElement('p'); p.textContent = copy; container.append(p); });
  }
  const cover = document.createElement('header');
  cover.className = 'about-cover'; cover.id = 'about-cover';
  const kicker = document.createElement('span'); kicker.className = 'about-kicker'; kicker.textContent = 'A PERSONAL FIELD GUIDE';
  const name = document.createElement('h1'); name.textContent = ABOUT_ME_CONTENT.cover.title;
  const tagline = document.createElement('p'); tagline.className = 'about-tagline'; tagline.textContent = ABOUT_ME_CONTENT.cover.subtitle;
  cover.append(kicker, name, tagline); content.append(cover);
  ABOUT_ME_CONTENT.chapters.forEach((chapter) => {
    const section = document.createElement('section');
    section.className = `about-chapter layout-${chapter.layout}`; section.id = `about-${chapter.id}`;
    const heading = document.createElement('header'); heading.className = 'about-chapter-heading';
    const number = document.createElement('span'); number.className = 'about-chapter-number'; number.textContent = chapter.number;
    const titleWrap = document.createElement('div');
    const title = document.createElement('h2'); title.textContent = chapter.title;
    const subtitle = document.createElement('p'); subtitle.textContent = chapter.subtitle;
    titleWrap.append(title, subtitle); heading.append(number, titleWrap); section.append(heading);
    chapter.sections.forEach((unit) => {
      const block = document.createElement('div'); block.className = 'about-text-block';
      if (unit.heading) { const h3 = document.createElement('h3'); h3.textContent = unit.heading; block.append(h3); }
      appendParagraphs(block, unit.paragraphs);
      section.append(block);
    });
    content.append(section);
  });
  const contact = document.createElement('footer'); contact.className = 'about-contact'; contact.id = 'about-contact';
  const contactTitle = document.createElement('h2'); contactTitle.textContent = 'Contact';
  const email = document.createElement('a'); email.href = `mailto:${ABOUT_ME_CONTENT.contact.email}`; email.textContent = ABOUT_ME_CONTENT.contact.email;
  contact.append(contactTitle, email);
  const socials = ABOUT_ME_CONTENT.contact.social.filter((item) => item.url);
  socials.forEach((item) => { const link = document.createElement('a'); link.href = item.url; link.target = '_blank'; link.rel = 'noreferrer'; link.textContent = item.name; contact.append(link); });
  content.append(contact);
  root.querySelector('button').addEventListener('click', () => { root.hidden = true; document.body.classList.remove('reading-about'); });
  return { element: root, open() { root.hidden = false; document.body.classList.add('reading-about'); root.scrollTop = 0; } };
}
