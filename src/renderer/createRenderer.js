import * as THREE from 'three';

export function createRenderer() {
  // 使用 ACES 色调映射柔化高光，保持天空渐层的电影感。
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setClearColor('#b7d8f0', 1);
  return renderer;
}
