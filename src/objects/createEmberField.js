import * as THREE from 'three';

/** 从书页表面采样冷白微粒，模拟被光蚕食后消散的纸屑。 */
export function createEmberField(scene, root, pages, bookSize) {
  const count = 720;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const starts = new Float32Array(count * 3);
  const worldStarts = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const delays = new Float32Array(count);
  const color = new THREE.Color();

  for (let index = 0; index < count; index++) {
    const offset = index * 3;
    starts[offset] = 0.04 + Math.random() * (bookSize.width - 0.1);
    starts[offset + 1] = (Math.random() - 0.5) * bookSize.height;
    starts[offset + 2] = pages[Math.floor(Math.random() * pages.length)].rightZ
      + Math.random() * 0.02;
    velocities[offset] = (Math.random() - 0.5) * 1.8;
    velocities[offset + 1] = 0.8 + Math.random() * 1.8;
    velocities[offset + 2] = (Math.random() - 0.5) * 1.4;
    delays[index] = Math.random() * 0.26;
    color.setRGB(0.78 + Math.random() * 0.22, 0.88 + Math.random() * 0.12, 1.0);
    colors[offset] = color.r;
    colors[offset + 1] = color.g;
    colors[offset + 2] = color.b;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 0.036, vertexColors: true, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'Paper embers';
  points.visible = false;
  points.renderOrder = 9;
  scene.add(points);

  const state = { progress: 0, active: false };
  function activate() {
    root.updateWorldMatrix(true, true);
    const localPoint = new THREE.Vector3();
    for (let index = 0; index < count; index++) {
      const offset = index * 3;
      localPoint.set(starts[offset], starts[offset + 1], starts[offset + 2]);
      root.localToWorld(localPoint);
      worldStarts[offset] = positions[offset] = localPoint.x;
      worldStarts[offset + 1] = positions[offset + 1] = localPoint.y;
      worldStarts[offset + 2] = positions[offset + 2] = localPoint.z;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius += 8;
    state.progress = 0;
    state.active = true;
    points.visible = true;
  }

  function update() {
    if (!state.active) return;
    for (let index = 0; index < count; index++) {
      const offset = index * 3;
      const progress = THREE.MathUtils.clamp((state.progress - delays[index]) / (1 - delays[index]), 0, 1);
      const distance = progress * 2.4;
      positions[offset] = worldStarts[offset] + velocities[offset] * distance;
      positions[offset + 1] = worldStarts[offset + 1] + velocities[offset + 1] * distance + progress * progress * 0.45;
      positions[offset + 2] = worldStarts[offset + 2] + velocities[offset + 2] * distance;
    }
    geometry.attributes.position.needsUpdate = true;
    material.opacity = Math.max(0, 0.92 * (1 - state.progress));
    if (state.progress >= 1) {
      state.active = false;
      points.visible = false;
    }
  }

  return {
    state,
    activate,
    update,
    dispose() {
      scene.remove(points);
      geometry.dispose();
      material.dispose();
    },
  };
}
