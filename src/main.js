import './styles.css';
import * as THREE from 'three';
import { loadSceneView } from './scene/loadSceneView.js';
import { createCameraMotion } from './animation/createCameraMotion.js';
import { createControlPanel } from './ui/createControlPanel.js';
import { loadBookLibrary } from './objects/book/bookLibrary.js';
import { createAboutMeReader } from './ui/createAboutMeReader.js';
import { createContentDial } from './ui/createContentDial.js';
import { createPageControl } from './ui/createPageControl.js';
import { createSkyRotation } from './environment/createSkyRotation.js';
import { createLegalNotice } from './ui/createLegalNotice.js';

const host = document.querySelector('#scene');
const isStudio = document.body.dataset.mode === 'studio';
const isBookEditor = document.body.dataset.mode === 'books';
const isAboutPreview = new URLSearchParams(window.location.search).has('aboutPreview');
const isAboutReader = new URLSearchParams(window.location.search).has('aboutReader');
const { sceneDraft, scene, camera, renderer, environment, clouds, controls,
  subjects, foldoutContent, readingLight } = await loadSceneView({ host, preview: isStudio || isBookEditor || isAboutPreview, foldoutPreview: isAboutPreview });
function onFoldoutWheel(event) {
  if (!event.shiftKey || subjects.activeId !== 'foldout') return;
  event.preventDefault();
  event.stopImmediatePropagation();
  subjects.scrollFoldout(event.deltaY);
}
host.addEventListener('wheel', onFoldoutWheel, { passive: false, capture: true });
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
function onBookClick(event) {
  const bounds = renderer.domElement.getBoundingClientRect();
  pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1,
    -((event.clientY - bounds.top) / bounds.height * 2 - 1));
  raycaster.setFromCamera(pointer, camera);
  const book = subjects.getBook();
  if (subjects.activeId !== 'book' || !book) return;
  const hit = raycaster.intersectObject(book.root, true).find(({ object }) => {
    let node = object;
    while (node && node !== book.root) {
      if (node.userData.role === 'page-block' || node.userData.role === 'front-hardcover') return true;
      node = node.parent;
    }
    return false;
  });
  if (!hit) return;
  const localPoint = book.root.worldToLocal(hit.point.clone());
  book.turnPage(localPoint.x >= 0 ? 1 : -1);
}
renderer.domElement.addEventListener('click', onBookClick);
const pageControl = isStudio || isBookEditor ? null : createPageControl({ subjects });
if (pageControl) {
  document.querySelector('#app').append(pageControl.element);
  pageControl.element.addEventListener('wheel', (event) => {
    renderer.domElement.dispatchEvent(new WheelEvent('wheel', {
      deltaX: event.deltaX, deltaY: event.deltaY, deltaMode: event.deltaMode,
      clientX: event.clientX, clientY: event.clientY, cancelable: true,
    }));
    event.preventDefault();
  }, { passive: false });
}
const cameraMotion = createCameraMotion(camera);
cameraMotion.hold();
const aboutReader = isStudio || isBookEditor ? null : createAboutMeReader();
if (aboutReader) {
  document.querySelector('#app').append(aboutReader.element);
  if (isAboutReader) aboutReader.open();
}
let contentDial = null;
if (!isStudio && !isBookEditor) {
  const books = await loadBookLibrary().catch((error) => { console.warn('[books] 书单加载失败', error); return []; });
  const items = [{ id: 'foldout', label: 'About Me', kind: 'foldout' },
    ...books.map((book) => ({ id: `book:${book.id}`, label: book.name || '未命名书本', kind: 'book', book }))];
  contentDial = createContentDial({ items, activeId: subjects.activeId === 'book' && subjects.getBookDefinition()?.id ? `book:${subjects.getBookDefinition().id}` : 'foldout', onSelect: (item) => item.kind === 'foldout' ? subjects.select('foldout') : subjects.selectBook(item.book) });
  subjects.onSelectionChange(({ id, bookId }) => contentDial?.setActive(id, bookId));
  document.querySelector('#app').append(contentDial.element);
}
const panel = isStudio
  ? createControlPanel({ environment, clouds, cameraMotion, controls, renderer,
    camera, subjects, loadBooks: loadBookLibrary, foldoutContent, sceneDraft })
  : null;
const skyRotation = !isStudio && !isBookEditor && !isAboutPreview
  ? await createSkyRotation({ environment, clouds, renderer }).catch((error) => { console.warn('[sky] 轮放预设加载失败', error); return null; })
  : null;
const legalNotice = !isStudio && !isBookEditor ? createLegalNotice() : null;
if (legalNotice) document.querySelector('#app').append(legalNotice.footer, legalNotice.dialog);

let frameId = 0;
const clock = new THREE.Clock();

function render(time) {
  frameId = requestAnimationFrame(render);
  // 将帧间隔封顶，切回标签页时避免动画突然跳变。
  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  skyRotation?.update(delta);
  environment.update(elapsed, delta);
  clouds.update(elapsed, delta);
  subjects.update(elapsed, delta);
  pageControl?.update();
  controls.update();
  renderer.render(scene, camera);
}

function resize() {
  const width = host.clientWidth;
  const height = host.clientHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  // 像素比封顶，控制高分屏的 GPU 开销。
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(width, height, false);
}

const resizeObserver = new ResizeObserver(resize);
resizeObserver.observe(host);
resize();
frameId = requestAnimationFrame(render);

// 页面卸载时释放动画循环、GUI 和 GPU 资源。
window.addEventListener('beforeunload', () => {
  cancelAnimationFrame(frameId);
  renderer.domElement.removeEventListener('click', onBookClick);
  host.removeEventListener('wheel', onFoldoutWheel, true);
  resizeObserver.disconnect();
  panel?.destroy();
  aboutReader?.element.remove();
  pageControl?.element.remove();
  contentDial?.dispose();
  legalNotice?.dispose();
  if (!panel) cameraMotion.dispose();
  controls.dispose();
  clouds.dispose();
  subjects.dispose();
  camera.remove(readingLight);
  scene.remove(camera);
  environment.dispose();
  renderer.dispose();
});

export { subjects };


