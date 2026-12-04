import * as THREE from 'three';
import { BOOK, BOOK_PAGE } from './bookConfig.js';

// Test-only static equivalents for visual comparison; no existing book implementation is changed.
export function createRibbonForHybridTest(parent, resources) {
  const geometry = new THREE.BoxGeometry(0.16, 1.22, 0.012, 4, 24, 1);
  const positions = geometry.attributes.position;
  const base = [];
  const falloff = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i) - 0.61;
    const z = positions.getZ(i);
    const t = (1.22 / 2 - positions.getY(i)) / 1.22;
    base.push(x / 0.08, y, z);
    falloff.push(t);
    positions.setY(i, y);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshPhysicalMaterial({ color: '#aa736b', roughness: 0.42, sheen: 0.32, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Test · ribbon bookmark';
  mesh.position.set(0, -BOOK.height / 2 + 0.035, BOOK_PAGE.baseZ + 6 * BOOK_PAGE.layerStep + BOOK_PAGE.thickness / 2);
  parent.add(mesh);
  resources.geometries.push(geometry);
  resources.materials.push(material);
  return {
    update(elapsed) {
      for (let i = 0; i < positions.count; i++) {
        const u = base[i * 3];
        const t = falloff[i];
        const flutter = THREE.MathUtils.smoothstep(t, 0.025, 0.16);
        const cycle = elapsed * Math.PI * 2;
        const originalY = base[i * 3 + 1];
        const originalZ = base[i * 3 + 2];
        const ribbonWidth = THREE.MathUtils.lerp(0.078, 0.16, THREE.MathUtils.smoothstep(t, 0.025, 0.14));
        positions.setXYZ(i,
          (u * ribbonWidth) / 2 + Math.sin(cycle - t * 4.2) * 0.055 * flutter,
          originalY + Math.sin(cycle * 2 - t * 3.1) * 0.012 * flutter,
          originalZ + Math.sin(cycle - t * 4.8 + u * 1.5) * 0.06 * flutter);
      }
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
    },
  };
}
