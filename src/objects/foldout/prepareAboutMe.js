import { ABOUT_ME_CONTENT } from './aboutMeContent.js';

function splitLongSection(section, limit = 820) {
  const pages = [];
  let current = { ...section, paragraphs: [] };
  let length = 0;
  for (const paragraph of section.paragraphs ?? []) {
    if (length && length + paragraph.length > limit) {
      pages.push(current);
      current = { paragraphs: [] };
      length = 0;
    }
    current.paragraphs.push(paragraph);
    length += paragraph.length;
  }
  if (current.paragraphs.length) pages.push(current);
  return pages;
}

export function prepareAboutMe(content = ABOUT_ME_CONTENT) {
  const panels = [{ kind: 'cover', title: content.cover.title, body: content.cover.subtitle, chapterId: 'cover' }];
  for (const chapter of content.chapters) {
    for (const section of chapter.sections) {
      const chunks = splitLongSection(section, 370);
      chunks.forEach((chunk, partIndex) => panels.push({
        kind: 'copy',
        title: section.heading || `${chapter.number}  ${chapter.title}${partIndex ? ' · 续' : ''}`,
        subtitle: section.heading ? `${chapter.number}  ${chapter.title}` : (partIndex === 0 ? chapter.subtitle : ''),
        body: chunk.paragraphs.join('\n\n'),
        chapterId: chapter.id,
        layout: chapter.layout,
      }));
    }
  }
  panels.push({ kind: 'contact', title: 'Contact', subtitle: '保持联系', body: content.contact.email, chapterId: 'contact' });
  const count = panels.length;
  panels.forEach((panel, index) => { panel.panelIndex = index; panel.totalPanels = count; });
  return { ...content, panels, panelCount: count };
}
