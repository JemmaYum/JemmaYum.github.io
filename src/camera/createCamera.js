import * as THREE from 'three';

export function createCamera() {
  // 透视相机保留真实空间尺度感；远景层后续可自然接入镜湖地平线。
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 300);
  // 略高于书本的侧前方阅读视角，保留页面纵深与书脊厚度。
  camera.position.set(0.2, 1.6, 17.6);
  camera.lookAt(0.2, 2.9, 1.0);
  return camera;
}
