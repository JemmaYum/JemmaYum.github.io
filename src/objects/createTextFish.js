import * as THREE from 'three';

const SCHOOL = [
  { phrase: '云 水 光 月 风', color: '#274a62', phase: 0.02, size: 3.6, depth: 9.2, height: 1.0 },
  { phrase: 'OMNIA · 梦', color: '#3c6074', phase: 0.31, size: 3.0, depth: 11.5, height: -0.6 },
  { phrase: '湖 心 回 声', color: '#4f6376', phase: 0.56, size: 4.0, depth: 13.2, height: 0.5 },
  { phrase: '信 未 寄 出', color: '#76584e', phase: 0.79, size: 3.3, depth: 10.3, height: -1.1 },
];

/** 用手写感中英字符排成鱼形，作为独立可复用的文字鱼群组件。 */
export function createTextFish(scene, camera) {
  const group = new THREE.Group();
  group.name = 'Typographic fish · words from the pages';
  group.visible = false;
  scene.add(group);

  const entries = SCHOOL.map((fish, index) => {
    const texture = new THREE.CanvasTexture(createFishCanvas(fish.phrase, fish.color, index));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const material = new THREE.SpriteMaterial({
      map: texture, transparent: true, opacity: 0, depthWrite: false,
      toneMapped: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.name = `Text fish ${index + 1}`;
    sprite.renderOrder = 8;
    group.add(sprite);
    return { fish, sprite, texture };
  });

  const reveal = { opacity: 0 };
  function update(elapsed) {
    group.visible = reveal.opacity > 0.001;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
    const viewCenter = camera.position.clone().addScaledVector(direction, 10.8);

    const schoolTravel = (0.38 + elapsed * 0.014) % 1;
    // 留在构图左中部游弋，避开右上角的 lil-gui 控制面板。
    const schoolX = THREE.MathUtils.lerp(-7.5, 1.5, schoolTravel);
    entries.forEach(({ fish, sprite }, index) => {
      const x = schoolX + (index - (entries.length - 1) / 2) * 2.05;
      const y = fish.height + Math.sin(elapsed * 0.42 + fish.phase * 8) * 0.32;
      const depth = (fish.depth - 10.8) * 0.18;
      sprite.position.copy(viewCenter)
        .addScaledVector(right, x)
        .addScaledVector(up, y)
        .addScaledVector(direction, -depth);
      sprite.scale.set(fish.size, fish.size * 0.5, 1);
      sprite.material.opacity = reveal.opacity * (0.95 + Math.sin(elapsed * 0.6 + index) * 0.035);
    });
  }

  return {
    group,
    reveal,
    update,
    dispose() {
      entries.forEach(({ sprite, texture }) => {
        sprite.material.dispose();
        texture.dispose();
      });
      scene.remove(group);
    },
  };
}

function createFishCanvas(phrase, color, variant) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = color;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = variant % 2 === 0
    ? '600 27px "Noto Serif SC", "Songti SC", "SimSun", serif'
    : '600 25px "DM Sans", "Microsoft YaHei", sans-serif';

  const glyphs = Array.from(phrase.replaceAll(' ', ''));
  const rowStep = 25;
  for (let row = -3; row <= 3; row++) {
    const normalizedY = row / 3;
    const halfWidth = 145 * Math.sqrt(Math.max(0, 1 - normalizedY * normalizedY));
    const left = 285 - halfWidth;
    const right = 285 + halfWidth;
    drawGlyphRibbon(context, glyphs, left, right, 128 + row * rowStep, row + 3);
  }

  // 鱼尾也由字符排出一个收束的扇形，不额外绘制实体鱼片。
  for (let row = -2; row <= 2; row++) {
    const y = 128 + row * 22;
    const reach = 54 * (1 - Math.abs(row) / 3);
    drawGlyphRibbon(context, ['风', '·', '水', '光'], 126 - reach, 137, y, row + 2);
  }

  context.fillStyle = '#29495e';
  context.font = 'bold 15px serif';
  context.fillText('·', 423, 128);
  return canvas;
}

function drawGlyphRibbon(context, glyphs, left, right, y, offset) {
  if (right - left < 12) return;
  const width = right - left;
  const count = Math.max(1, Math.floor(width / 22));
  for (let index = 0; index < count; index++) {
    const x = left + ((index + 0.5) / count) * width;
    const glyph = glyphs[(index + offset) % glyphs.length];
    context.fillText(glyph, x, y);
  }
}
