import * as THREE from 'three';
import { createBook } from '../objects/book/createBook.js';
import { createFoldout } from '../objects/foldout/createFoldout.js';
import { DEFAULT_SCENE } from './sceneConfig.js';

const SUBJECTS = [
  { id: 'foldout', label: '风琴折页', create: (scene, camera) => createFoldout(scene, camera) },
];

export function createSubjectManager({ scene, camera, controls, preview = false, foldoutContent, cameraViews, cameraAutoRead = true, foldoutPreview = false }) {
  const viewSource = cameraViews ?? DEFAULT_SCENE.config.camera.views;
  const CAMERA = Object.fromEntries(Object.entries(viewSource).map(([id, view]) => [id, {
    position: new THREE.Vector3(...view.position), target: new THREE.Vector3(...view.target),
  }]));
  const bookOptions = { size: 'standard', preset: 'journal', cover: 'perforated', preview, previewPose: 'pages' };
  const subjectEntries = [...SUBJECTS.map((entry) => entry.id === 'foldout'
    ? { ...entry, create: (scene, camera) => createFoldout(scene, camera, foldoutContent) } : entry),
  { id: 'book', label: '书本', create: (scene, camera) => createBook(scene, camera, bookOptions) }];
  const registry = new Map(subjectEntries.map((entry) => [entry.id, entry]));
  const instances = new Map();
  let activeId = 'foldout';
  let transition = null;
  let queuedId = null;
  let queuedBook = null;
  let selectedBookId = null;
  const selectionListeners = new Set();
  let readingInterrupted = !cameraAutoRead;
  const cameraFrom = new THREE.Vector3();
  const targetFrom = new THREE.Vector3();
  const bookFocusOffset = new THREE.Vector3();
  const bookDesiredOffset = new THREE.Vector3();
  const bookPageCenter = new THREE.Vector3();
  const bookFocusStep = new THREE.Vector3();
  const readingStart = CAMERA.foldout.position.clone();
  const readingEnd = CAMERA.foldout.target.clone().add(new THREE.Vector3(0, 0.15, foldoutPreview ? Math.min(44, 7.6 + foldoutContent.panels.length * 0.72) : (window.innerWidth < 640 ? 9.4 : 5.4)));
  const foldout = registry.get('foldout').create(scene, camera);
  instances.set('foldout', foldout);

  controls.target.copy(CAMERA.foldout.target);
  camera.position.copy(CAMERA.foldout.position);
  if (foldoutPreview) camera.position.copy(readingEnd);
  controls.update();
  foldout.replayEntrance();
  const onCameraInput = () => { readingInterrupted = true; };
  controls.addEventListener('start', onCameraInput);

  function beginExit(id) {
    const current = instances.get(activeId);
    if (!current) return;
    if (transition) { queuedId = id; return; }
    if (current.readyToExit === false) { queuedId = id; return; }
    queuedId = null;
    readingInterrupted = true;
    transition = { from: activeId, to: id };
    cameraFrom.copy(camera.position);
    targetFrom.copy(controls.target);
    current.exit(() => {
      const previousId = activeId;
      if (previousId === 'book') {
        current.dispose();
        instances.delete('book');
      } else {
        current.group.visible = false;
      }
      activeId = id;
      bookFocusOffset.set(0, 0, 0);
      const view = CAMERA[id];
      camera.position.copy(view.position);
      controls.target.copy(view.target);
      const damping = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = damping;
      camera.position.copy(view.position);
      camera.lookAt(view.target);
      let next = instances.get(id);
      if (!next) {
        next = registry.get(id).create(scene, camera);
        instances.set(id, next);
      } else {
        next.group.visible = true;
        next.replayEntrance?.();
      }
      transition = null;
      if (id === 'foldout') readingInterrupted = !cameraAutoRead;
      selectionListeners.forEach((listener) => listener({ id: activeId, bookId: selectedBookId }));
      if (queuedBook) {
        const book = queuedBook;
        queuedBook = null;
        selectBook(book);
      } else if (queuedId && queuedId !== activeId) {
        const nextId = queuedId;
        queuedId = null;
        beginExit(nextId);
      }
    });
  }

  function select(id) {
    if (!registry.has(id) || id === activeId) return false;
    if (transition) { queuedId = id; queuedBook = null; return true; }
    if (preview) {
      const previous = instances.get(activeId);
      if (activeId === 'book') {
        previous.dispose();
        instances.delete('book');
      } else previous.group.visible = false;
      activeId = id;
      bookFocusOffset.set(0, 0, 0);
      camera.position.copy(CAMERA[id].position);
      controls.target.copy(CAMERA[id].target);
      controls.update();
      if (id === 'book') instances.set('book', registry.get('book').create(scene, camera));
      else instances.get(id).group.visible = true;
      selectionListeners.forEach((listener) => listener({ id: activeId, bookId: selectedBookId }));
      return true;
    }
    beginExit(id);
    return true;
  }

  function selectBook(book) {
    if (!book?.id) return false;
    if (transition || (activeId === 'book' && instances.get('book')?.readyToExit === false)) {
      queuedBook = book;
      queuedId = null;
      return true;
    }
    selectedBookId = book.id;
    bookOptions.book = book;
    bookOptions.size = book.size;
    bookOptions.preset = book.preset;
    bookOptions.cover = book.cover;
    if (activeId === 'book') {
      const current = instances.get('book');
      if (preview) {
        current.dispose();
        instances.set('book', registry.get('book').create(scene, camera));
        selectionListeners.forEach((listener) => listener({ id: activeId, bookId: selectedBookId }));
      } else {
        readingInterrupted = true;
        transition = { from: 'book', to: 'book' };
        cameraFrom.copy(camera.position);
        targetFrom.copy(controls.target);
        current.exit(() => {
          current.dispose();
          bookFocusOffset.set(0, 0, 0);
          instances.set('book', registry.get('book').create(scene, camera));
          transition = null;
          selectionListeners.forEach((listener) => listener({ id: activeId, bookId: selectedBookId }));
          if (queuedBook) { const next = queuedBook; queuedBook = null; selectBook(next); }
          else if (queuedId && queuedId !== activeId) { const next = queuedId; queuedId = null; beginExit(next); }
        });
      }
      return true;
    }
    return select('book');
  }

  function update(elapsed, delta) {
    const current = instances.get(activeId);
    current?.update(activeId === 'book' ? elapsed : delta, delta);
    if (queuedBook && !transition && current?.readyToExit) { const book = queuedBook; queuedBook = null; selectBook(book); }
    if (queuedId && !transition && current?.readyToExit) beginExit(queuedId);
    if (transition) {
      const exitProgress = current?.exitProgress ?? 0;
      const start = transition.from === 'book' ? 0.72 : 0.68;
      const blend = THREE.MathUtils.smoothstep(exitProgress, start, 1);
      const view = CAMERA[transition.to];
      camera.position.lerpVectors(cameraFrom, view.position, blend);
      controls.target.lerpVectors(targetFrom, view.target, blend);
    } else if (activeId === 'foldout' && !readingInterrupted) {
      const blend = THREE.MathUtils.smoothstep(foldout.entranceProgress, 0.62, 1);
      camera.position.lerpVectors(foldoutPreview ? readingEnd : readingStart, readingEnd, blend);
    } else if (activeId === 'book' && !preview) {
      const pageWidth = current?.readyToExit ? current.getReadingPageCenter?.(bookPageCenter) : 0;
      const distance = camera.position.distanceTo(controls.target);
      const focusWeight = pageWidth > 0
        ? 1 - THREE.MathUtils.smoothstep(distance, pageWidth * 2.5, pageWidth * 4.8)
        : 0;
      bookDesiredOffset.copy(bookPageCenter).sub(CAMERA.book.target).multiplyScalar(focusWeight);
      bookFocusStep.copy(bookDesiredOffset).sub(bookFocusOffset)
        .multiplyScalar(1 - Math.exp(-delta * 3.5));
      bookFocusOffset.add(bookFocusStep);
      camera.position.add(bookFocusStep);
      controls.target.add(bookFocusStep);
    }
  }

  function turnPage(direction) { return instances.get(activeId)?.turnPage(direction); }
  function scrollFoldout(delta) {
    if (activeId !== 'foldout' || transition) return;
    foldout.setProgress(foldout.progress + delta * 0.00055);
  }
  function setFoldoutContent(content) { return foldout.setContent(content); }
  function setBookSize(size) {
    if (transition) return false;
    bookOptions.size = size;
    if (bookOptions.book) bookOptions.book = { ...bookOptions.book, size };
    if (preview && activeId !== 'book') return select('book');
    if (activeId === 'book' && instances.has('book')) {
      instances.get('book').dispose();
      instances.set('book', registry.get('book').create(scene, camera));
    }
    return true;
  }
  function setBookPreset(preset) {
    bookOptions.preset = preset;
    if (bookOptions.book) bookOptions.book = { ...bookOptions.book, preset };
    instances.get('book')?.setPreset(preset);
  }
  function setBookCover(cover) {
    bookOptions.cover = cover;
    if (bookOptions.book) bookOptions.book = { ...bookOptions.book, cover };
    if (preview && activeId !== 'book') select('book');
    instances.get('book')?.setCover(cover);
    if (preview) setBookPreviewPose('cover');
  }
  function setBookPreviewPose(pose) {
    bookOptions.previewPose = pose;
    if (preview && activeId !== 'book') select('book');
    instances.get('book')?.setPreviewPose(pose);
  }
  function setBookPreviewPage(index) { instances.get('book')?.previewPage(index); }
  function setBookPagePreview(index, url) { instances.get('book')?.setPageImage(index, url); }
  function setBookMarkdownPreview(index, markdown) { instances.get('book')?.setPageMarkdown(index, markdown); }
  function setBookRibbonColor(color) {
    if (bookOptions.book) bookOptions.book = { ...bookOptions.book, ribbonColor: color };
    instances.get('book')?.setRibbonColor(color);
  }
  function setBookPalette(palette) {
    if (bookOptions.book) bookOptions.book = { ...bookOptions.book, palette: { ...palette } };
    instances.get('book')?.setPalette(palette);
  }
  function setBookPageLayout(layout) {
    if (bookOptions.book) bookOptions.book = { ...bookOptions.book, pageLayout: layout };
    instances.get('book')?.setPageLayout(layout);
  }
  function setBookRibbonLength(ratio) {
    if (bookOptions.book) bookOptions.book = { ...bookOptions.book, ribbonLength: ratio };
    instances.get('book')?.setRibbonLength(ratio);
  }
  function setBookCoverPreview(url) {
    if (url?.startsWith('/assets/books/custom-covers/') && bookOptions.book) {
      bookOptions.book = { ...bookOptions.book, coverImage: url };
    }
    if (preview && activeId !== 'book') select('book');
    instances.get('book')?.setCoverImage(url);
    if (preview) setBookPreviewPose('cover');
  }
  function setBookCoverWindows(windows) {
    if (bookOptions.book) bookOptions.book = { ...bookOptions.book, coverWindows: { ...windows } };
    instances.get('book')?.setCoverWindowSettings(windows);
  }
  function setBookCoverMaterial(material) {
    if (bookOptions.book) bookOptions.book = { ...bookOptions.book, coverMaterial: material };
    instances.get('book')?.setCoverMaterial(material);
  }
  function setBookCoverText(text) {
    if (bookOptions.book) bookOptions.book = { ...bookOptions.book, coverText: { ...text } };
    instances.get('book')?.setCoverText(text);
  }
  function setBookDefinition(book) {
    if (transition) return false;
    bookOptions.book = book;
    bookOptions.size = book.size;
    bookOptions.preset = book.preset;
    bookOptions.cover = book.cover;
    if (activeId !== 'book') return select('book');
    instances.get('book')?.dispose();
    instances.set('book', registry.get('book').create(scene, camera));
    return true;
  }
  function setDefaultBookDefinition(book) {
    bookOptions.book = book;
    bookOptions.size = book.size;
    bookOptions.preset = book.preset;
    bookOptions.cover = book.cover;
  }
  function dispose() {
    controls.removeEventListener('start', onCameraInput);
    for (const instance of instances.values()) instance.dispose();
    instances.clear();
    selectionListeners.clear();
  }
  return {
    subjects: subjectEntries.map(({ id, label }) => ({ id, label })), select, selectBook, update, turnPage, scrollFoldout, setFoldoutContent, dispose,
    setBookSize, setBookPreset, setBookCover, setBookPreviewPose, setBookDefinition, setDefaultBookDefinition,
    setBookRibbonColor, setBookRibbonLength,
    setBookPalette, setBookPageLayout,
    setBookCoverPreview, setBookCoverWindows, setBookCoverMaterial, setBookCoverText, setBookPreviewPage, setBookPagePreview, setBookMarkdownPreview,
    get activeId() { return activeId; },
    get active() { return instances.get(activeId); },
    get pageState() { return transition ? null : instances.get(activeId)?.pageState ?? null; },
    getBook() { return instances.get('book') ?? null; },
    getBookDefinition() { return bookOptions.book ?? null; },
    get selectedBookId() { return selectedBookId; },
    onSelectionChange(listener) { selectionListeners.add(listener); return () => selectionListeners.delete(listener); },
    getCameraViews() { return Object.fromEntries(Object.entries(CAMERA).map(([id, view]) => [id, {
      position: view.position.toArray(), target: view.target.toArray(),
    }])); },
  };
}



