const TAU = Math.PI * 2;
const wrap = (value, count) => (value % count + count) % count;

export function createContentDial({ items, activeId, onSelect }) {
  const element = document.createElement('section');
  element.className = 'content-dial';
  element.setAttribute('aria-label', '内容选择器');
  element.innerHTML = '<div class="content-dial-glass"><div class="content-dial-center" aria-hidden="true">OMNIA</div><div class="content-dial-items"></div></div><span class="content-dial-marker" aria-hidden="true">◆</span>';
  const labels = element.querySelector('.content-dial-items');
  const nodes = items.map((item, index) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'content-dial-item';
    node.dataset.index = index;
    node.innerHTML = '<span class="content-dial-tick"></span><span class="content-dial-label"></span>';
    node.querySelector('.content-dial-label').textContent = item.label;
    node.setAttribute('aria-label', item.label);
    labels.append(node);
    return node;
  });
  const step = TAU / Math.max(1, items.length);
  let activeIndex = Math.max(0, items.findIndex((item) => item.id === activeId));
  let angle = -activeIndex * step;
  let velocity = 0;
  let pointer = null;
  let frame = 0;
  let timer = 0;
  let moved = false;
  const touchMode = window.matchMedia('(hover: none)').matches;
  let touchExpanded = false;
  let targetScale = 0.29;
  let scale = targetScale;
  let scaleVelocity = 0;
  let springFrame = 0;
  function spring() {
    scaleVelocity = (scaleVelocity + (targetScale - scale) * 0.085) * 0.78;
    scale += scaleVelocity;
    element.style.setProperty('--dial-scale', scale.toFixed(4));
    element.style.setProperty('--dial-reveal', Math.max(0, Math.min(1, (scale - 0.29) / 0.71)).toFixed(3));
    if (Math.abs(targetScale - scale) > 0.001 || Math.abs(scaleVelocity) > 0.001) springFrame = requestAnimationFrame(spring);
    else springFrame = 0;
  }
  function expand(value) {
    targetScale = value;
    if (!springFrame) springFrame = requestAnimationFrame(spring);
  }
  function sense(event) {
    if (touchMode || pointer || event.pointerType === 'touch') return;
    const x = (event.clientX - window.innerWidth * 0.69) / (window.innerWidth * 0.25);
    const y = Math.max(0, 1 - Math.abs(event.clientY - window.innerHeight / 2) / (window.innerHeight * 0.37));
    const proximity = Math.max(0, Math.min(1, x)) * y;
    expand(0.29 + proximity * 0.71);
  }
  function closeOnOutside(event) {
    if (touchMode && !element.contains(event.target)) { touchExpanded = false; expand(0.29); }
  }
  function onWindowBlur() { if (!pointer && !touchMode) expand(0.29); }
  window.addEventListener('pointermove', sense, { passive: true });
  window.addEventListener('blur', onWindowBlur);
  document.addEventListener('pointerdown', closeOnOutside);
  const selectedIndex = () => wrap(Math.round(-angle / step), items.length);
  function draw() {
    const selected = selectedIndex();
    nodes.forEach((node, index) => {
      const rotation = index * step + angle - Math.PI / 2;
      node.style.transform = `translate(-50%, -50%) rotate(${rotation}rad) translateY(calc(var(--dial-radius) * -1)) rotate(${-rotation}rad)`;
      node.classList.toggle('is-selected', index === selected);
      node.setAttribute('aria-pressed', String(index === selected));
    });
  }
  function commit() {
    clearTimeout(timer);
    const index = selectedIndex();
    timer = window.setTimeout(() => {
      if (index === activeIndex) return;
      if (onSelect(items[index])) activeIndex = index;
      else { angle = -activeIndex * step; draw(); }
    }, 160);
  }
  function animate() {
    if (pointer) return;
    velocity *= 0.84;
    angle += velocity;
    const target = Math.round(angle / step) * step;
    if (Math.abs(velocity) < 0.003) angle += (target - angle) * 0.27;
    draw();
    if (Math.abs(velocity) > 0.003 || Math.abs(target - angle) > 0.002) frame = requestAnimationFrame(animate);
    else { angle = target; draw(); commit(); }
  }
  function pointerAngle(event) {
    const rect = element.getBoundingClientRect();
    return Math.atan2(event.clientY - rect.top - rect.height / 2, event.clientX - rect.left - rect.width / 2);
  }
  element.addEventListener('pointerdown', (event) => {
    if (!items.length) return;
    if (touchMode && !touchExpanded) { touchExpanded = true; expand(1); return; }
    expand(1);
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    pointer = { id: event.pointerId, angle: pointerAngle(event), time: performance.now(), x: event.clientX, y: event.clientY };
    velocity = 0;
    moved = false;
    element.classList.add('is-dragging');
    element.setPointerCapture(event.pointerId);
  });
  element.addEventListener('pointermove', (event) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const next = pointerAngle(event);
    let delta = next - pointer.angle;
    if (delta > Math.PI) delta -= TAU;
    if (delta < -Math.PI) delta += TAU;
    if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 5) moved = true;
    if (moved) {
      angle += delta;
      velocity = Math.max(-0.11, Math.min(0.11, delta * 16 / Math.max(8, performance.now() - pointer.time)));
      draw();
    }
    pointer.angle = next;
    pointer.time = performance.now();
  });
  function finish(event) {
    if (!pointer || event.pointerId !== pointer.id) return;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const clicked = !moved && event.type === 'pointerup' && element.contains(hit)
      ? hit.closest('.content-dial-item') : null;
    pointer = null;
    element.classList.remove('is-dragging');
    if (!touchMode) sense(event);
    if (clicked) { angle = -Number(clicked.dataset.index) * step; velocity = 0; draw(); commit(); }
    else frame = requestAnimationFrame(animate);
  }
  element.addEventListener('pointerup', finish);
  element.addEventListener('pointercancel', finish);
  element.addEventListener('click', (event) => { if (moved) event.preventDefault(); }, true);
  draw();
  return {
    element,
    setActive(id, bookId) {
      const index = items.findIndex((item) => item.id === (id === 'book' ? `book:${bookId}` : id));
      if (index < 0) return;
      activeIndex = index;
      if (!pointer) { cancelAnimationFrame(frame); angle = -index * step; velocity = 0; draw(); }
    },
    dispose() { cancelAnimationFrame(frame); cancelAnimationFrame(springFrame); clearTimeout(timer); window.removeEventListener('pointermove', sense); window.removeEventListener('blur', onWindowBlur); document.removeEventListener('pointerdown', closeOnOutside); },
  };
}
