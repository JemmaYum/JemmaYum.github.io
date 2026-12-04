const TARGETS = [
  ['cover', '封面'], ['paper', '纸张'], ['edge', '纸边'], ['ink', '文字'], ['ribbon', '绸带'],
];

function hexToHsv(hex) {
  const [r, g, b] = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  let hue = 0;
  if (delta) hue = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return { h: (hue * 60 + 360) % 360, s: max ? delta / max : 0, v: max };
}

function hsvToHex({ h, s, v }) {
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  const sector = Math.floor(h / 60) % 6;
  const rgb = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][sector];
  return `#${rgb.map((value) => Math.round((value + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}

export function createBookColorPicker({ elements }) {
  const list = elements['color-targets'];
  const ring = elements['hue-ring'];
  const square = elements['sv-square'];
  const hexInput = elements['color-hex'];
  const buttons = new Map();
  let active = 'cover';
  let hsv = { h: 0, s: 0, v: 1 };

  function inputFor(key) { return elements[key === 'ribbon' ? 'ribbon-color' : `palette-${key}`]; }
  function render() {
    const hex = inputFor(active).value;
    elements['color-title'].textContent = TARGETS.find(([key]) => key === active)[1];
    elements['color-current'].style.background = hex;
    hexInput.value = hex.toUpperCase();
    square.style.setProperty('--picker-hue', `hsl(${hsv.h} 100% 50%)`);
    elements['sv-cursor'].style.left = `${hsv.s * 100}%`;
    elements['sv-cursor'].style.top = `${(1 - hsv.v) * 100}%`;
    const angle = hsv.h * Math.PI / 180;
    elements['hue-cursor'].style.left = `${50 + Math.sin(angle) * 45}%`;
    elements['hue-cursor'].style.top = `${50 - Math.cos(angle) * 45}%`;
    for (const [key, button] of buttons) {
      button.classList.toggle('active', key === active);
      button.setAttribute('aria-pressed', String(key === active));
      button.querySelector('.color-target-swatch').style.background = inputFor(key).value;
      button.querySelector('.color-target-hex').textContent = inputFor(key).value.toUpperCase();
    }
  }
  function select(key) { active = key; hsv = hexToHsv(inputFor(key).value); render(); }
  function apply(hex) {
    inputFor(active).value = hex;
    inputFor(active).dispatchEvent(new Event('input', { bubbles: true }));
    render();
  }
  for (const [key, label] of TARGETS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'color-target';
    button.innerHTML = `<span class="color-target-swatch"></span><span class="color-target-name"></span><small class="color-target-hex"></small>`;
    button.querySelector('.color-target-name').textContent = label;
    button.addEventListener('click', () => select(key));
    list.append(button);
    buttons.set(key, button);
  }
  function track(element, update) {
    element.addEventListener('pointerdown', (event) => { element.setPointerCapture(event.pointerId); update(event); });
    element.addEventListener('pointermove', (event) => { if (element.hasPointerCapture(event.pointerId)) update(event); });
  }
  track(ring, (event) => {
    if (event.target === square || square.contains(event.target)) return;
    const rect = ring.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    hsv.h = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
    apply(hsvToHex(hsv));
  });
  track(square, (event) => {
    event.stopPropagation();
    const rect = square.getBoundingClientRect();
    hsv.s = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    hsv.v = 1 - Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    apply(hsvToHex(hsv));
  });
  hexInput.addEventListener('change', () => {
    const value = hexInput.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(value)) { hsv = hexToHsv(value); apply(value.toLowerCase()); }
    else render();
  });
  select(active);
  return { sync() { select(active); }, setActive: select };
}
