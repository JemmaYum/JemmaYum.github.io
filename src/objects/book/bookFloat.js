import * as THREE from 'three';

export function createBookFloat(root, camera) {
  const cameraPoint = (depth, side, height = 0) => {
    const forward = camera.getWorldDirection(new THREE.Vector3()).normalize();
    const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
    return camera.position.clone()
      .addScaledVector(forward, depth)
      .addScaledVector(right, side)
      .addScaledVector(camera.up, height);
  };
  const entryStart = cameraPoint(-4, 3.5, 1.2);
  const position = { x: entryStart.x, y: entryStart.y, z: entryStart.z };
  const size = { value: 0.38 };
  root.rotation.set(-0.12, -0.78, 0.24);
  root.scale.setScalar(size.value);

  function addEntrance(timeline) {
    const sidePass = cameraPoint(5, 5.5, 0.9);
    timeline.to(position, { x: sidePass.x, y: sidePass.y, z: sidePass.z, duration: 2.2, ease: 'sine.inOut' }, 0.2);
    timeline.to(position, { x: 0.2, y: 3.05, z: 0.8, duration: 2.6, ease: 'power2.out' }, 2.4);
    timeline.to(root.rotation, { x: -0.28, y: -0.22, z: -0.045, duration: 4.8, ease: 'power2.out' }, 0.2);
    timeline.to(size, { value: 0.92, duration: 4.8, ease: 'power2.out' }, 0.2);
  }

  function addExit(timeline) {
    const origin = new THREE.Vector3(position.x, position.y, position.z);
    const pathPoints = [
      origin,
      cameraPoint(12, -3, 2.2),
      cameraPoint(9, -8, 4),
      cameraPoint(3, -12, 5),
      cameraPoint(-7, -4, 2.5),
    ];
    const path = new THREE.CatmullRomCurve3(pathPoints, false, 'centripetal');
    const travel = { progress: 0 };
    const startY = root.rotation.y;
    timeline.to(travel, {
      progress: 1, duration: 3.9, ease: 'power1.inOut',
      onUpdate: () => {
        const point = path.getPointAt(travel.progress);
        position.x = point.x;
        position.y = point.y;
        position.z = point.z;
      },
    }, 0);
    timeline.to(root.rotation, { y: startY + Math.PI * 0.45, duration: 3.9, ease: 'sine.inOut' }, 0);
    timeline.to(root.rotation, { z: -1.3, duration: 3.9, ease: 'sine.inOut' }, 0);
    timeline.to(size, { value: 0.42, duration: 3.9, ease: 'power1.in' }, 0);
  }

  function update(elapsed, opened) {
    const breathing = opened ? Math.sin((elapsed - 5) * Math.PI * 2 / 5.8) * 0.085 : 0;
    root.position.set(position.x, position.y + breathing, position.z);
    root.scale.setScalar(size.value);
  }

  return { addEntrance, addExit, update };
}
