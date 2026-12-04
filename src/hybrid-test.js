import './styles.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createScene } from './scene/createScene.js';
import { createCamera } from './camera/createCamera.js';
import { createRenderer } from './renderer/createRenderer.js';
import { createEnvironment } from './environment/createEnvironment.js';
import { createPageStack, createPageMaterial, createPageBlockGeometry } from './objects/book/bookAppearance.js';
import { createBookMotion } from './objects/book/bookMotion.js';
import { createRibbonForHybridTest } from './objects/book/hybridTestParts.js';
import { BOOK, BOOK_PAGE, JOURNAL_PAGES } from './objects/book/bookConfig.js';

const host = document.querySelector('#scene');
const status = document.querySelector('#status');
const scene = createScene();
const camera = createCamera();
camera.position.set(0.2, 3.0, 11.5);
const renderer = createRenderer();
host.appendChild(renderer.domElement);
const environment = createEnvironment(scene, camera, host);
environment.controls.enabled = false;
camera.lookAt(0.2, 3.05, 0.8);

const resources = { geometries: [], materials: [], textures: [] };
const root = new THREE.Group();
root.name = 'Hybrid book test root';
scene.add(root);
const pageEdge = new THREE.MeshStandardMaterial({ color: '#e9e4d9', roughness: 1, side: THREE.DoubleSide });
const paper = new THREE.MeshStandardMaterial({ color: '#f4f0e7', roughness: 0.94, side: THREE.DoubleSide });
resources.materials.push(pageEdge, paper);
const pageMaterials = JOURNAL_PAGES.map((filename) => createPageMaterial(filename, resources));
const core = new THREE.Mesh(createPageBlockGeometry(BOOK.width - BOOK_PAGE.spineGap / 2, BOOK.height - 0.06), pageEdge);
core.name = 'Test · procedural paper core';
core.position.set(BOOK_PAGE.spineGap / 2, 0, -0.14);
root.add(core);
resources.geometries.push(core.geometry);
const pages = createPageStack(root, true, pageMaterials, paper, pageEdge, resources).pages;
const ribbon = createRibbonForHybridTest(root, resources);

let gltfRoot;
let coverPivot;
let shellResources = [];
let playing = true;
let flightRequested = false;
let shaderPreview = new URLSearchParams(window.location.search).get('shader') === '1';
let testMotion;

new GLTFLoader().load('/assets/books/hybrid-book-shell.glb', (gltf) => {
  gltfRoot = gltf.scene;
  gltfRoot.name = 'Hybrid GLB shell';
  gltfRoot.traverse((object) => {
    if (object.isMesh) {
      shellResources.push(object.geometry);
      if (Array.isArray(object.material)) shellResources.push(...object.material);
      else if (object.material) shellResources.push(object.material);
    }
  });
  root.add(gltfRoot);
  coverPivot = gltfRoot.getObjectByName('Book_FrontCover_Pivot');
  if (!coverPivot) throw new Error('GLB 中缺少 Book_FrontCover_Pivot');

  // Minimal adapter: mirror legacy hinge state into the GLB pivot, leaving bookMotion untouched.
  const legacyCover = new THREE.Group();
  legacyCover.rotation.y = Math.PI;
  legacyCover.position.z = -0.01;
  root.add(legacyCover);
  testMotion = createBookMotion({ root, camera, leftHalf: legacyCover, animatedPages: pages, ribbon, startOpen: !new URLSearchParams(location.search).has('entrance') });
  status.textContent = `GLB 已加载：${gltfRoot.children.length} 个根子节点；${pages.length} 张动态页。`;
  const originalUpdate = testMotion.update;
  testMotion.update = (elapsed, delta) => {
    originalUpdate(elapsed, delta);
    coverPivot.rotation.set(0, legacyCover.rotation.y, 0);
    coverPivot.position.z = legacyCover.position.z;
  };
  if (new URLSearchParams(window.location.search).get('flight') === '1') {
    window.setTimeout(() => {
      flightRequested = true;
      testMotion.exit();
      status.textContent = 'URL 测试模式：已触发合页与整书退场路径';
    }, 6500);
  }
  if (new URLSearchParams(window.location.search).get('flip') === '1') {
    window.setTimeout(() => {
      testMotion.turnPage(1);
      status.textContent = 'URL 测试模式：已触发单页翻阅';
    }, 6500);
  }
}, undefined, (error) => {
  console.error(error);
  status.textContent = `GLB 加载失败：${error.message}`;
});

document.querySelector('#toggle').addEventListener('click', () => {
  playing = !playing;
  if (playing) testMotion?.resume();
  else testMotion?.pause();
  status.textContent = playing ? '动画播放中' : '动画已暂停';
});
document.querySelector('#cover').addEventListener('click', () => {
  testMotion?.turnPage(1);
  status.textContent = '已触发一张动态页面翻阅';
});
document.querySelector('#shader').addEventListener('click', () => {
  shaderPreview = !shaderPreview;
  status.textContent = shaderPreview ? '页面溶解 Shader 预览已开启' : '页面溶解 Shader 预览已关闭';
});
document.querySelector('#flight').addEventListener('click', () => {
  if (flightRequested) {
    status.textContent = '飞行路径已触发；刷新测试页可重新演示';
    return;
  }
  flightRequested = true;
  testMotion?.exit();
  status.textContent = '已触发复用的合页与整书退场路径';
});

const clock = new THREE.Clock();
let frameId;
function resize() {
  const width = host.clientWidth;
  const height = host.clientHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(width, height, false);
}
const resizeObserver = new ResizeObserver(resize);
resizeObserver.observe(host);
resize();
function render() {
  frameId = requestAnimationFrame(render);
  const delta = Math.min(clock.getDelta(), 0.05);
  if (testMotion && playing) {
    testMotion.update(clock.elapsedTime, delta);
    pages.forEach((page, index) => {
      page.burn.value = shaderPreview ? (clock.elapsedTime * 0.12 + index / pages.length) % 1 : 0;
    });
  }
  renderer.render(scene, camera);
}
render();
window.addEventListener('beforeunload', () => {
  cancelAnimationFrame(frameId);
  resizeObserver.disconnect();
  testMotion?.dispose();
  resources.geometries.forEach((geometry) => geometry.dispose());
  resources.materials.forEach((material) => material.dispose());
  resources.textures.forEach((texture) => texture.dispose());
  shellResources.forEach((resource) => resource.dispose?.());
  renderer.dispose();
  environment.dispose();
});
