import * as THREE from 'three';
import { JOURNAL_PAGES, BOOK_SIZES, getBookDimensions } from './bookConfig.js';
import { createPageMaterial, createBoardGeometry, createPageBlockGeometry, createPageStack, addPanel, createCoverArt, updateCoverArt, createSpine, addStitching, addDanglingThread, addRibbonBookmark, applyBookPageStyle, setBookPageImage, setBookPageMarkdown } from './bookAppearance.js';
import { BOOK_PRESETS } from './bookPresets.js';
import { BOOK_COVERS } from './bookCovers.js';
import { paletteFromPreset, layoutFromPreset } from './bookStyles.js';
import { createBookMotion } from './bookMotion.js';
import { drawComposedCover, drawWindowCover, COMPOSED_COVERS, WINDOW_COVERS } from './coverLayouts.js';
import { BOOK_COVER_MATERIALS, createLeatherBumpTexture } from './coverMaterials.js';
import { BOOK_BASE_APPEARANCE } from './bookBaseAppearance.js';

/** 创建可独立加入任意 Three.js 场景的程序化线装书。 */
export function createBook(scene, camera, options = {}) {
  const definition = options.book;
  const selectedSize = BOOK_SIZES[definition?.size ?? options.size] ? (definition?.size ?? options.size) : 'standard';
  const pageCount = definition?.pageCount ?? JOURNAL_PAGES.length;
  const dimensions = { ...getBookDimensions(selectedSize), pageCount };
  const root = new THREE.Group();
  root.name = 'OMNIA floating stitched book';
  root.position.set(...BOOK_BASE_APPEARANCE.root.position);
  root.rotation.set(...BOOK_BASE_APPEARANCE.root.rotation);
  root.scale.setScalar(BOOK_BASE_APPEARANCE.root.scale);
  scene.add(root);

  const resources = { geometries: [], materials: [], textures: [] };
  const paper = new THREE.MeshStandardMaterial({ ...BOOK_BASE_APPEARANCE.materials.paper, side: THREE.DoubleSide });
  const pageEdge = new THREE.MeshStandardMaterial({ ...BOOK_BASE_APPEARANCE.materials.pageEdge, side: THREE.DoubleSide });
  const pageMaterials = Array.from({ length: pageCount }, (_, index) =>
    createPageMaterial(!definition ? JOURNAL_PAGES[index] : null, resources, index + 1,
      (dimensions.width - dimensions.spineGap / 2 - index * 0.002 * dimensions.widthScale)
      / (dimensions.height - index * 0.002 * dimensions.heightScale)));
  let disposed = false;
  if (definition) definition.pages?.forEach((url, index) => {
    if (url && pageMaterials[index]) setBookPageImage(pageMaterials[index], url);
  });
  if (definition) definition.pageMarkdown?.forEach((markdown, index) => {
    if (markdown && pageMaterials[index]) setBookPageMarkdown(pageMaterials[index], markdown);
  });
  else fetch('/book-pages.json', { cache: 'no-store' }).then((response) => response.json()).then((manifest) => {
    if (disposed) return;
    Object.entries(manifest.pages ?? {}).forEach(([index, url]) => {
      if (pageMaterials[Number(index)] && typeof url === 'string' && url.startsWith('/assets/books/custom-pages/')) {
        setBookPageImage(pageMaterials[Number(index)], url);
      }
    });
  }).catch((error) => console.warn('[book] 页面配置加载失败', error));
  resources.materials.push(paper, pageEdge);

  // The spine group is the fixed frame; the front cover rotates around its origin.
  const spineAssembly = createSpine(root, pageEdge, resources, dimensions);
  const spineCore = spineAssembly.getObjectByName('Hidden spine bridge');

  // Front hardcover is hinged to the spine assembly and folds over the page block.
  const leftHalf = new THREE.Group();
  leftHalf.name = 'Hardcover · front board hinge';
  leftHalf.userData.role = 'front-hardcover';
  leftHalf.rotation.y = Math.PI;
  leftHalf.position.z = -0.01;
  spineAssembly.add(leftHalf);

  // The rear board, page block core, and individual leaves form one continuous book body.
  const backCover = addPanel(root, 0, 0, -0.28 * dimensions.widthScale,
    createBoardGeometry(dimensions.width, dimensions.height, false, dimensions), paper, resources);
  backCover.name = 'Hardcover · back board';

  const pageBlock = new THREE.Group();
  pageBlock.name = 'Page Block · paper core and leaves';
  pageBlock.userData.role = 'page-block';
  root.add(pageBlock);
  const coreWidth = dimensions.width - dimensions.spineGap / 2;
  const core = new THREE.Mesh(createPageBlockGeometry(coreWidth, dimensions.height - 0.06 * dimensions.heightScale, dimensions), pageEdge);
  core.name = 'Compressed paper core';
  core.position.set(dimensions.spineGap / 2, 0, -0.14 * dimensions.widthScale);
  core.receiveShadow = true;
  pageBlock.add(core);
  resources.geometries.push(core.geometry);

  const rightPages = createPageStack(pageBlock, true, pageMaterials, paper, pageEdge, resources, dimensions);

  // 前封面固定在左半本外侧；左半本折叠时封面一起移动，只发生一次开合。
  const coverPivot = new THREE.Group();
  coverPivot.name = 'Front cover attached to book hinge';
  coverPivot.position.z = -0.4;
  leftHalf.add(coverPivot);
  let selectedCover = BOOK_COVERS[definition?.cover ?? options.cover] ? (definition?.cover ?? options.cover) : 'perforated';
  let coverHasHoles = selectedCover === 'perforated' && !definition?.coverImage;
  let coverGeometry = createBoardGeometry(dimensions.width, dimensions.height, coverHasHoles, dimensions);
  const coverMaterial = new THREE.MeshPhysicalMaterial({
    ...BOOK_BASE_APPEARANCE.materials.cover, side: THREE.DoubleSide,
  });
  resources.materials.push(coverMaterial);
  const leatherBump = createLeatherBumpTexture();
  resources.textures.push(leatherBump);
  const wovenNormal = new THREE.TextureLoader().load(BOOK_BASE_APPEARANCE.files.wovenNormal);
  wovenNormal.wrapS = wovenNormal.wrapT = THREE.RepeatWrapping;
  wovenNormal.anisotropy = 8;
  resources.textures.push(wovenNormal);
  function setCoverMaterial(id) {
    const style = BOOK_COVER_MATERIALS[id] ?? BOOK_COVER_MATERIALS.smooth;
    coverMaterial.map = null;
    coverMaterial.bumpMap = id === 'leather' ? leatherBump : null;
    coverMaterial.normalMap = id === 'fabric' || id === 'linen' ? wovenNormal : null;
    if (id === 'fabric') wovenNormal.repeat.set(2.2, 3.4);
    else if (id === 'linen') wovenNormal.repeat.set(1.3, 2);
    coverMaterial.normalScale.set(id === 'linen' ? .65 : .42, id === 'linen' ? .65 : .42);
    coverMaterial.bumpScale = style.bumpScale;
    coverMaterial.roughness = style.roughness;
    coverMaterial.sheen = style.sheen;
    coverMaterial.sheenColor.set('#ffffff');
    coverMaterial.clearcoat = style.clearcoat;
    coverMaterial.clearcoatRoughness = .85;
    coverMaterial.needsUpdate = true;
  }
  setCoverMaterial(definition?.coverMaterial ?? 'smooth');
  const cover = new THREE.Mesh(coverGeometry, coverMaterial);
  cover.position.set(-dimensions.width, 0, 0.105 * dimensions.widthScale);
  cover.castShadow = true;
  cover.receiveShadow = true;
  coverPivot.add(cover);
  resources.geometries.push(coverGeometry);

  let selectedPreset = BOOK_PRESETS[definition?.preset ?? options.preset] ? (definition?.preset ?? options.preset) : 'journal';
  let selectedPalette = { ...paletteFromPreset(selectedPreset), ...definition?.palette };
  let selectedLayout = definition?.pageLayout ?? layoutFromPreset(selectedPreset);
  const coverArt = createCoverArt(selectedCover, undefined, undefined, dimensions.width / dimensions.height);
  resources.textures.push(coverArt);
  const art = new THREE.Mesh(
    new THREE.PlaneGeometry(dimensions.width - 0.18 * dimensions.widthScale, dimensions.height - 0.18 * dimensions.heightScale),
    // 封面印刷只在外侧可见；翻开后内侧保持素色，不再出现一张重复封面。
    new THREE.MeshBasicMaterial({ map: coverArt, transparent: true, depthWrite: false, side: THREE.BackSide }),
  );
  art.position.set(-dimensions.width / 2, 0, 0.065 * dimensions.widthScale);
  coverPivot.add(art);
  resources.geometries.push(art.geometry);
  resources.materials.push(art.material);

  const binding = new THREE.Group();
  binding.name = 'Binding · sewing loops and tail';
  binding.userData.role = 'binding';
  spineAssembly.add(binding);
  addStitching(binding, resources, dimensions);
  addDanglingThread(binding, resources, dimensions);

  const animatedPages = rightPages.pages;
  const bookmarkGroup = new THREE.Group();
  bookmarkGroup.name = 'Ribbon Bookmark';
  bookmarkGroup.userData.role = 'ribbon-bookmark';
  root.add(bookmarkGroup);
  const ribbon = addRibbonBookmark(bookmarkGroup, resources, dimensions, definition?.ribbonLength ?? 1.22 / 3.72);
  const animation = createBookMotion({ root, camera, leftHalf, animatedPages, ribbon, dimensions, startOpen: options.preview });
  const readingPageScale = new THREE.Vector3();
  function getReadingPageCenter(out) {
    const width = dimensions.width - dimensions.spineGap / 2;
    root.updateWorldMatrix(true, true);
    out.set(dimensions.spineGap / 2 + width / 2, 0, 0);
    pageBlock.localToWorld(out);
    pageBlock.getWorldScale(readingPageScale);
    return width * readingPageScale.x;
  }

  function setPreviewPose(pose) {
    if (!options.preview) return;
    leftHalf.rotation.y = pose === 'cover' ? Math.PI : 0.42;
    leftHalf.position.z = pose === 'cover' ? -0.01 : 0;
  }
  setPreviewPose(options.previewPose);

  function setCoverGeometry(withHoles) {
    if (coverHasHoles === withHoles) return;
    const previousGeometry = coverGeometry;
    coverGeometry = createBoardGeometry(dimensions.width, dimensions.height, withHoles, dimensions);
    cover.geometry = coverGeometry;
    resources.geometries.splice(resources.geometries.indexOf(previousGeometry), 1, coverGeometry);
    previousGeometry.dispose();
    coverHasHoles = withHoles;
  }

  let coverImageRequest = null;
  let loadedCoverImage = null;
  let loadedCoverUrl = null;
  let coverWindows = { ...definition?.coverWindows };
  let coverText = { ...definition?.coverText };
  let pageStyleTimer = null;
  function resolvedCoverText() {
    const isOriginal = definition?.id === 'original-journal' || !definition;
    return {
      title: coverText.title || (isOriginal ? 'OMNIA' : definition.name),
      subtitle: coverText.subtitle || (isOriginal ? 'wonders by jemmayum' : 'A BOOK OF SMALL WONDERS'),
    };
  }
  function setCover(id) {
    if (!BOOK_COVERS[id]) return;
    coverImageRequest = null;
    loadedCoverImage = null;
    loadedCoverUrl = null;
    setCoverGeometry(id === 'perforated');
    selectedCover = id;
    drawSelectedCoverArt();
  }

  function drawSelectedCoverArt() {
    const text = resolvedCoverText();
    updateCoverArt(coverArt, selectedCover, selectedPalette.ink,
      text.title, text.subtitle, coverWindows[selectedCover]);
  }

  function drawCoverImage(image) {
      const canvas = coverArt.image;
      if (COMPOSED_COVERS.has(selectedCover) || WINDOW_COVERS.has(selectedCover)) {
        const text = resolvedCoverText();
        const draw = WINDOW_COVERS.has(selectedCover) ? drawWindowCover : drawComposedCover;
        draw(canvas, selectedCover, {
          image, ink: selectedPalette.ink,
          title: text.title,
          subtitle: text.subtitle,
          settings: coverWindows[selectedCover],
        });
        coverArt.needsUpdate = true;
        return;
      }
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
      ctx.drawImage(image, (canvas.width - image.width * scale) / 2,
        (canvas.height - image.height * scale) / 2, image.width * scale, image.height * scale);
      coverArt.needsUpdate = true;
  }

  function setCoverImage(url) {
    if (!url) { setCover(selectedCover); return; }
    coverImageRequest = url;
    setCoverGeometry(false);
    if (loadedCoverUrl === url && loadedCoverImage) {
      drawCoverImage(loadedCoverImage);
      return;
    }
    const image = new Image();
    image.onload = () => {
      if (disposed || coverImageRequest !== url) return;
      loadedCoverImage = image;
      loadedCoverUrl = url;
      drawCoverImage(image);
    };
    image.onerror = () => console.warn(`[book] 封面图片加载失败：${url}`);
    image.src = url;
  }

  function applyStyle({ updatePages = true, updateCover = true } = {}) {
    coverMaterial.color.set(selectedPalette.cover);
    paper.color.set(selectedPalette.paper);
    pageEdge.color.set(selectedPalette.edge);
    rightPages.pages.forEach((page) => page.edgeMaterial.color.set(selectedPalette.edge));
    ribbon.material.color.set(definition?.ribbonColor ?? BOOK_PRESETS[selectedPreset].ribbon);
    if (updateCover) {
      if (coverImageRequest) setCoverImage(coverImageRequest);
      else if (definition?.coverImage) setCoverImage(definition.coverImage);
      else drawSelectedCoverArt();
    }
    if (updatePages) refreshPageStyle();
  }

  function refreshPageStyle() {
    pageMaterials.forEach((material) => applyBookPageStyle(material, {
      palette: selectedPalette, layout: selectedLayout, title: definition?.name ?? 'OMNIA',
    }));
  }

  function setPreset(id) {
    if (!BOOK_PRESETS[id]) return;
    selectedPreset = id;
    if (!definition?.palette) selectedPalette = paletteFromPreset(id);
    if (!definition?.pageLayout) selectedLayout = layoutFromPreset(id);
    applyStyle();
  }

  function setPalette(palette) {
    const coverArtChanged = palette.ink !== selectedPalette.ink;
    const pageChanged = palette.paper !== selectedPalette.paper || palette.ink !== selectedPalette.ink;
    selectedPalette = { ...selectedPalette, ...palette };
    applyStyle({ updateCover: coverArtChanged, updatePages: false });
    if (pageChanged) {
      clearTimeout(pageStyleTimer);
      pageStyleTimer = setTimeout(() => {
        pageStyleTimer = null;
        if (!disposed) refreshPageStyle();
      }, 120);
    }
  }

  function setCoverWindowSettings(windows) {
    coverWindows = { ...windows };
    if (coverImageRequest) setCoverImage(coverImageRequest);
    else drawSelectedCoverArt();
  }
  function setCoverText(text) {
    coverText = { ...text };
    if (coverImageRequest) setCoverImage(coverImageRequest);
    else drawSelectedCoverArt();
  }

  function setPageLayout(layout) {
    selectedLayout = layout;
    pageMaterials.forEach((material) => applyBookPageStyle(material, {
      palette: selectedPalette, layout: selectedLayout, title: definition?.name ?? 'OMNIA',
    }));
  }

  setPreset(selectedPreset);

  return {
    root,
    getReadingPageCenter,
    update: animation.update,
    turnPage: animation.turnPage,
    get pageState() { return animation.pageState; },
    previewPage: animation.previewPage,
    exit: animation.exit,
    get readyToExit() { return animation.readyToExit; },
    get exitProgress() { return animation.exitProgress; },
    setPreset,
    setPalette,
    setPageLayout,
    setCover,
    setCoverImage,
    setCoverMaterial,
    setCoverWindowSettings,
    setCoverText,
    setRibbonColor(color) { ribbon.material.color.set(color); },
    setRibbonLength(ratio) { ribbon.setLengthRatio(ratio); },
    setPreviewPose,
    get size() { return selectedSize; },
    setPageImage(index, url) {
      if (pageMaterials[index]) setBookPageImage(pageMaterials[index], url);
    },
    setPageMarkdown(index, markdown) {
      if (pageMaterials[index]) setBookPageMarkdown(pageMaterials[index], markdown);
    },
    dispose() {
      disposed = true;
      clearTimeout(pageStyleTimer);
      animation.dispose();
      resources.geometries.forEach((geometry) => geometry.dispose());
      resources.materials.forEach((material) => material.dispose());
      resources.textures.forEach((texture) => texture.dispose());
      scene.remove(root);
    },
  };
}

