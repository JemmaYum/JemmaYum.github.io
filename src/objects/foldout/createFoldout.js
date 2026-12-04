import * as THREE from 'three';
import { FOLDOUT_BASE_APPEARANCE } from './foldoutBaseAppearance.js';
import { FOLDOUT_CONTENT } from './foldoutContent.js';

export function createFoldout(scene, camera, initialContent = FOLDOUT_CONTENT) {
  const group = new THREE.Group();
  scene.add(group);
  const base = FOLDOUT_BASE_APPEARANCE;
  let content = initialContent;
  const { width, rows } = base.panel;
  const pageUrls = content.pages ?? [];
  const count = pageUrls.length || content.panels?.length || base.panel.count;
  const length = width * 1.25;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * (rows + 1) * 4 * 3);
  const uv = new Float32Array(count * (rows + 1) * 4 * 2);
  const indices = [];
  for (let panel = 0; panel < count; panel++) {
    const groupStart = indices.length;
    for (let row = 0; row <= rows; row++) {
      for (let column = 0; column < 4; column++) {
        const id = (panel * (rows + 1) + row) * 4 + column;
        uv[id * 2] = column / 3;
        uv[id * 2 + 1] = 1 - row / rows;
        if (row < rows && column < 3) {
          const next = id + 4;
          indices.push(id, next, id + 1, next, next + 1, id + 1);
        }
      }
    }
    geometry.addGroup(groupStart, indices.length - groupStart, panel);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const materials = Array.from({ length: count }, () => new THREE.MeshStandardMaterial({
    color: base.materials.paper, roughness: base.materials.roughness, side: THREE.DoubleSide,
  }));
  const paper = new THREE.Mesh(geometry, materials);
  paper.frustumCulled = false;
  group.add(paper);
  const loader = new THREE.TextureLoader();
  const loaded = new Map();
  let textureGeneration = 0;
  function syncTextures(index) {
    const generation = ++textureGeneration;
    for (let panel = 0; panel < count; panel++) {
      const inRange = Math.abs(panel - index) <= 2;
      const active = loaded.get(panel);
      if (!inRange && active) {
        active.dispose();
        loaded.delete(panel);
        materials[panel].map = null;
        materials[panel].needsUpdate = true;
      }
      if (!inRange || active || !pageUrls[panel]) continue;
      const texture = loader.load(pageUrls[panel], () => {
        if (loaded.get(panel) !== texture) return;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        materials[panel].map = texture;
        materials[panel].color.set('#ffffff');
        materials[panel].needsUpdate = true;
      });
      loaded.set(panel, texture);
    }
  }
  function setContent(next) {
    if (next.pages?.length !== count) return false;
    content = next;
    return true;
  }
  const edgeGeometry = new THREE.BufferGeometry();
  const edgePositions = new Float32Array((count * rows + 1) * 6);
  edgeGeometry.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3));
  const edge = new THREE.LineSegments(edgeGeometry, new THREE.LineBasicMaterial({ color: base.materials.edge }));
  group.add(edge);
  let target = 0, current = 0;
  let entranceTime = 0;
  let floatTime = 0;
  let exitTime = -1;
  let onExitComplete = null;
  const exitDuration = base.motion.exitDuration;
  const exitRoute = new THREE.CatmullRomCurve3([], false, 'centripetal');
  exitRoute.arcLengthDivisions = 100;
  const entranceDuration = base.motion.entranceDuration;
  const cameraOrigin = new THREE.Vector3();
  const cameraRotation = new THREE.Quaternion();
  const route = new THREE.CatmullRomCurve3([], false, 'centripetal');
  route.arcLengthDivisions = 120;
  const flightPoint = new THREE.Vector3();
  function replayEntrance() {
    exitTime = -1;
    onExitComplete = null;
    target = 0;
    current = 0;
    floatTime = 0;
    entranceTime = 0;
    camera.updateMatrixWorld();
    camera.getWorldPosition(cameraOrigin);
    camera.getWorldQuaternion(cameraRotation);
    route.points = [
      new THREE.Vector3(-1.5, 0.1, 4.8),
      new THREE.Vector3(-3.2, 0.55, 4.0),
      new THREE.Vector3(-4.7, 1.1, 1.8),
      new THREE.Vector3(-5.8, 1.7, -2.2),
      new THREE.Vector3(-5.5, 1.8, -6.4),
      new THREE.Vector3(-3.6, 1.25, -9.2),
      new THREE.Vector3(-1.6, 0.65, -11.2),
      new THREE.Vector3(0, 0, 0),
    ];
    for (let i = 0; i < route.points.length - 1; i++) route.points[i].applyQuaternion(cameraRotation).add(cameraOrigin);
    route.updateArcLengths();
  }
  function exit(done) {
    if (exitTime >= 0) return;
    exitTime = 0;
    onExitComplete = done;
    camera.updateMatrixWorld();
    camera.getWorldPosition(cameraOrigin);
    camera.getWorldQuaternion(cameraRotation);
    exitRoute.points = [
      group.position.clone(),
      new THREE.Vector3(0, -1.4, 0.2),
      new THREE.Vector3(-0.5, -3.2, 1.2),
      new THREE.Vector3(-2.5, -4.3, 4.8),
      new THREE.Vector3(-3.8, -3.7, 9.4),
      new THREE.Vector3(-2.5, -1.5, 15.5),
    ];
    for (let i = 1; i < exitRoute.points.length; i++) exitRoute.points[i].applyQuaternion(cameraRotation).add(cameraOrigin);
    exitRoute.updateArcLengths();
  }
  replayEntrance();
  function setProgress(value) { target = THREE.MathUtils.clamp(value, 0, 1); }
  function turnPage(direction) {
    if (exitTime >= 0 || entranceTime < entranceDuration * 0.96 || Math.abs(target - current) > 0.025) return false;
    target = THREE.MathUtils.clamp(Math.round(target * (count - 1) + direction) / (count - 1), 0, 1);
    return target;
  }
  function update(delta) {
    floatTime += delta;
    if (exitTime >= 0) exitTime = Math.min(exitDuration, exitTime + delta);
    entranceTime = Math.min(entranceDuration, entranceTime + delta);
    const t = entranceTime / entranceDuration;
    const travel = t * t * (3 - 2 * t);
    const unfold = THREE.MathUtils.smoothstep(t, 0.67, 0.96);
    route.getPointAt(travel, flightPoint);
    group.position.copy(flightPoint);
    const floatWeight = THREE.MathUtils.smoothstep(t, 0.78, 0.96);
    if (exitTime < 0) group.position.y += Math.sin(floatTime * 1.05) * 0.075 * floatWeight;
    const exitProgress = exitTime < 0 ? 0 : exitTime / exitDuration;
    const pack = THREE.MathUtils.smoothstep(exitProgress, 0, 0.43);
    if (exitTime >= 0) {
      const travel = THREE.MathUtils.smoothstep(exitProgress, 0.16, 1);
      exitRoute.getPointAt(travel, flightPoint);
      group.position.copy(flightPoint);
      group.rotation.set(-0.25 * pack, 0.12 * travel, -0.12 * travel);
    }
    group.rotation.set(-0.06 * (1 - unfold), (0.25 + Math.sin(travel * Math.PI) * 0.32) * (1 - unfold), Math.sin(travel * Math.PI) * 0.13 * (1 - unfold));
    group.scale.setScalar(1);
    current += (target - current) * (1 - Math.exp(-delta * 3));
    const focus = current * (count - 1);
    const p = geometry.attributes.position;
    for (let panel = 0; panel < count; panel++) {
      for (let row = 0; row <= rows; row++) {
        const s = panel + row / rows;
        const distance = s - focus;
        const fold = Math.max(0, Math.min(1, (Math.abs(distance) - 0.75) / 1.35));
        const alternating = Math.sin(Math.PI * s);
        const openZ = -fold * (0.42 + 0.22 * alternating * alternating) - Math.max(0, -distance) * 0.12;
        const openY = (focus - s + 0.5) * length * (1 - fold * 0.42);
        const stackY = -s * 0.035;
        const stackZ = (Math.floor(s) % 2 ? 1 - (s % 1) : s % 1) * 0.24;
        const release = THREE.MathUtils.smoothstep(unfold, s / count * 0.45, 0.65 + s / count * 0.35) * (1 - pack);
        const z = THREE.MathUtils.lerp(stackZ, openZ, release);
        const y = THREE.MathUtils.lerp(stackY, openY, release);
        for (let column = 0; column < 4; column++) {
          const id = (panel * (rows + 1) + row) * 4 + column;
          p.setXYZ(id, (column / 3 - 0.5) * width, y, z);
        }
        if (row === 0 || panel === count - 1) {
          const edgeIndex = (panel * rows + row) * 6;
          edgePositions[edgeIndex] = -width / 2; edgePositions[edgeIndex + 1] = y; edgePositions[edgeIndex + 2] = z - 0.012;
          edgePositions[edgeIndex + 3] = width / 2; edgePositions[edgeIndex + 4] = y; edgePositions[edgeIndex + 5] = z - 0.012;
        }
      }
    }
    syncTextures(Math.round(focus));
    p.needsUpdate = true;
    geometry.computeVertexNormals();
    edgeGeometry.attributes.position.needsUpdate = true;
    if (exitTime >= exitDuration && onExitComplete) {
      const complete = onExitComplete;
      onExitComplete = null;
      complete();
    }
    return focus;
  }
  function dispose() { scene.remove(group); geometry.dispose(); edgeGeometry.dispose(); materials.forEach((material) => material.dispose()); loaded.forEach((texture) => texture.dispose()); edge.material.dispose(); }
  return { group, setProgress, setContent, turnPage, replayEntrance, exit, update, dispose,
    get pageState() { return { index: Math.round(target * (count - 1)), total: count, busy: exitTime >= 0 || entranceTime < entranceDuration * 0.96 || Math.abs(target - current) > 0.025 }; },
    get progress() { return target; },
    get entranceProgress() { return entranceTime / entranceDuration; },
    get exitProgress() { return exitTime < 0 ? 0 : exitTime / exitDuration; },
  };
}



