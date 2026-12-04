export function createPageControl({ subjects }) {
  const element = document.createElement('nav');
  element.className = 'page-control';
  element.setAttribute('aria-label', '翻页');
  element.innerHTML = '<button type="button" class="page-control-prev" aria-label="上一页"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg></button><span class="page-control-count" aria-live="polite"></span><button type="button" class="page-control-next" aria-label="下一页"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>';
  const previous = element.querySelector('.page-control-prev');
  const next = element.querySelector('.page-control-next');
  const count = element.querySelector('.page-control-count');
  let lastLabel = '';
  function update() {
    const state = subjects.pageState;
    element.hidden = !state || state.total < 2;
    if (!state || state.total < 2) return;
    const index = Math.max(0, Math.min(state.total - 1, state.index));
    const label = `${String(index + 1).padStart(2, '0')} <span>/</span> ${String(state.total).padStart(2, '0')}`;
    if (label !== lastLabel) { count.innerHTML = label; lastLabel = label; }
    previous.disabled = state.busy || index === 0;
    next.disabled = state.busy || index === state.total - 1;
  }
  previous.addEventListener('click', () => { if (!previous.disabled) { subjects.turnPage(-1); update(); } });
  next.addEventListener('click', () => { if (!next.disabled) { subjects.turnPage(1); update(); } });
  update();
  return { element, update };
}
