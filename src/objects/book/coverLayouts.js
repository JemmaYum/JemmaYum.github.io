export const COMPOSED_COVERS = new Set(['offset-editorial', 'edge-split', 'layered-cards']);
export const WINDOW_COVERS = new Set(['window-large', 'window-square', 'window-circle']);
const blurredPictureCache = new WeakMap();

const WINDOW_FRAMES = {
  'window-large': { x: 28, y: 118, width: 414, height: 296, shape: 'rect', titleX: 42, titleY: 516 },
  'window-square': { x: 180, y: 295, width: 290, height: 290, shape: 'rect', titleX: 42, titleY: 190 },
  'window-circle': { x: 240, y: 100, width: 228, height: 228, shape: 'circle', titleX: 42, titleY: 526 },
};

export function getWindowSettings(id, settings) {
  const base = WINDOW_FRAMES[id];
  if (!base) return null;
  if (!settings) return { x: base.x / 512, y: base.y / 768, width: base.width / 512, height: base.height / 768 };
  const width = Math.max(.15, Math.min(1, settings.width));
  const height = id === 'window-large' ? Math.max(.15, Math.min(1, settings.height)) : width * 512 / 768;
  return {
    x: Math.max(0, Math.min(1 - width, settings.x)),
    y: Math.max(0, Math.min(1 - height, settings.y)),
    width, height,
  };
}

export function drawWindowCover(canvas, id, { image = null, ink = '#454744', title = 'OMNIA', subtitle = 'A BOOK OF SMALL WONDERS', settings = null } = {}) {
  const base = WINDOW_FRAMES[id];
  if (!base) return false;
  const values = getWindowSettings(id, settings);
  const frame = { x: values.x * 512, y: values.y * 768, width: values.width * 512,
    height: values.height * 768, shape: base.shape };
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  const scale = Math.min(canvas.width / 512, canvas.height / 768);
  ctx.translate((canvas.width - 512 * scale) / 2, (canvas.height - 768 * scale) / 2);
  ctx.scale(scale, scale);
  ctx.beginPath();
  if (frame.shape === 'circle') ctx.arc(frame.x + frame.width / 2, frame.y + frame.height / 2, frame.width / 2, 0, Math.PI * 2);
  else ctx.rect(frame.x, frame.y, frame.width, frame.height);
  ctx.clip();
  if (image) cropImage(ctx, image, frame.x, frame.y, frame.width, frame.height);
  else block(ctx, frame.x, frame.y, frame.width, frame.height, ink, .12);
  ctx.restore();
  ctx.save();
  ctx.translate((canvas.width - 512 * scale) / 2, (canvas.height - 768 * scale) / 2);
  ctx.scale(scale, scale);
  const titleY = frame.y + frame.height > 600 ? 190 : 680;
  label(ctx, title, subtitle, 42, titleY, 420, ink, 31);
  ctx.restore();
  return true;
}

function cropImage(ctx, image, x, y, width, height) {
  const scale = Math.max(width / image.width, height / image.height);
  ctx.drawImage(image, x + (width - image.width * scale) / 2,
    y + (height - image.height * scale) / 2, image.width * scale, image.height * scale);
}

function block(ctx, x, y, width, height, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
  ctx.globalAlpha = 1;
}

function picture(ctx, image, x, y, width, height, ink, blur = false) {
  if (image) {
    if (blur) {
      const cacheKey = `${x}:${y}:${width}:${height}`;
      let cached = blurredPictureCache.get(image)?.get(cacheKey);
      if (!cached) {
        cached = document.createElement('canvas');
        cached.width = 512; cached.height = 768;
        const blurred = cached.getContext('2d');
        blurred.beginPath(); blurred.rect(x, y, width, height); blurred.clip();
        blurred.filter = 'blur(28px)';
        cropImage(blurred, image, x - 30, y - 30, width + 60, height + 60);
        const entries = blurredPictureCache.get(image) ?? new Map();
        entries.set(cacheKey, cached);
        blurredPictureCache.set(image, entries);
      }
      ctx.drawImage(cached, 0, 0);
    } else {
      ctx.save();
      ctx.beginPath(); ctx.rect(x, y, width, height); ctx.clip();
      cropImage(ctx, image, x, y, width, height);
      ctx.restore();
    }
  } else block(ctx, x, y, width, height, ink, blur ? .12 : .20);
}

function label(ctx, title, subtitle, x, y, width, ink, size, align = 'left') {
  ctx.fillStyle = ink;
  ctx.textAlign = align;
  ctx.font = `600 ${size}px Georgia, "Microsoft YaHei", serif`;
  ctx.fillText(title, x, y, width);
  ctx.font = '14px Arial, sans-serif';
  ctx.globalAlpha = .75;
  ctx.fillText(subtitle, x, y + 31, width);
  ctx.globalAlpha = 1;
}

export function drawComposedCover(canvas, id, { image = null, ink = '#454744', title = 'OMNIA', subtitle = 'A BOOK OF SMALL WONDERS' } = {}) {
  if (!COMPOSED_COVERS.has(id)) return false;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  const scale = Math.min(canvas.width / 512, canvas.height / 768);
  ctx.translate((canvas.width - 512 * scale) / 2, (canvas.height - 768 * scale) / 2);
  ctx.scale(scale, scale);

  if (id === 'offset-editorial') {
    picture(ctx, image, 154, 78, 358, 506, ink, true);
    picture(ctx, image, 100, 130, 318, 414, ink);
    block(ctx, 38, 86, 110, 11, ink, .65);
    block(ctx, 38, 552, 194, 3, ink, .7);
    label(ctx, title, subtitle, 38, 630, 420, ink, 38);
    block(ctx, 38, 685, 340, 1, ink, .35);
    ctx.font = '12px Arial, sans-serif'; ctx.fillStyle = ink;
    ctx.fillText('OMNIA  /  01', 38, 711);
  } else if (id === 'edge-split') {
    picture(ctx, image, 252, -30, 290, 600, ink, true);
    picture(ctx, image, 284, 0, 228, 525, ink);
    block(ctx, 0, 0, 274, 768, ink, .08);
    block(ctx, 46, 78, 5, 112, ink, .7);
    label(ctx, title, subtitle, 48, 325, 206, ink, 32);
    block(ctx, 48, 665, 414, 1, ink, .45);
    ctx.font = '12px Arial, sans-serif'; ctx.fillStyle = ink;
    ctx.fillText('WONDERS  /  JEMMAYUM', 48, 699);
  } else {
    picture(ctx, image, 0, 280, 512, 360, ink, true);
    block(ctx, 58, 94, 386, 520, ink, .13);
    picture(ctx, image, 168, 135, 308, 330, ink);
    block(ctx, 36, 213, 156, 308, ink, .18);
    block(ctx, 52, 225, 2, 264, ink, .65);
    label(ctx, title, subtitle, 52, 579, 406, ink, 36);
    block(ctx, 52, 648, 408, 2, ink, .5);
    ctx.font = '12px Arial, sans-serif'; ctx.fillStyle = ink;
    ctx.fillText('OMNIA  /  NOTES', 52, 681);
  }
  ctx.restore();
  return true;
}
