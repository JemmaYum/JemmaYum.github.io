import * as THREE from 'three';

export const BOOK_COVER_MATERIALS = {
  smooth: { name: '平滑封面', roughness: .82, bumpScale: 0, sheen: 0, clearcoat: 0 },
  leather: { name: '软皮革', roughness: .87, bumpScale: .028, sheen: 0, clearcoat: .12 },
  fabric: { name: '布艺', roughness: .97, bumpScale: 0, sheen: .28, clearcoat: 0 },
  linen: { name: '棉麻', roughness: 1, bumpScale: 0, sheen: .18, clearcoat: 0 },
};

function noise(x, y) {
  const seed = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return seed - Math.floor(seed);
}

export function createLeatherBumpTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const grain = noise(x, y) - .5;
      const pores = noise(Math.floor(x / 7), Math.floor(y / 7));
      const value = 128 + grain * 18 + (pores > .72 ? -28 : 7);
      const offset = (y * 256 + x) * 4;
      image.data[offset] = image.data[offset + 1] = image.data[offset + 2] = Math.max(0, Math.min(255, value));
      image.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.4, 2.2);
  texture.anisotropy = 8;
  return texture;
}
