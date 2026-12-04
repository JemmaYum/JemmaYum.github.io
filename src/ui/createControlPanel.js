import GUI from 'lil-gui';
import { BOOK_SIZES } from '../objects/book/bookConfig.js';
import { BOOK_COVERS } from '../objects/book/bookCovers.js';
import { BOOK_PAGE_LAYOUTS } from '../objects/book/bookStyles.js';
import { loadFoldouts, saveFoldout, publishFoldout } from '../objects/foldout/foldoutLibrary.js';
import { listScenes, saveScene, publishScene } from '../scene/sceneLibrary.js';

export function createControlPanel({ environment, clouds, cameraMotion, controls, renderer, camera, subjects, loadBooks, foldoutContent, sceneDraft }) {
  const gui = new GUI({ title: 'OMNIA · 场景工作台', width: 280 });
  const sky = gui.addFolder('天空与太阳');
  sky.addColor(environment.parameters, 'skyTop').name('天空蓝').onChange((value) => {
    // ShaderMaterial 的 uniforms 可在运行时更新，不需要重新编译 shader。
    environment.sky.material.uniforms.topColor.value.set(value);
  });
  sky.addColor(environment.parameters, 'skyHorizon').name('地平线色').onChange((value) => {
    environment.sky.material.uniforms.horizonColor.value.set(value);
  });
  sky.add(environment.parameters, 'sunIntensity', 0, 5, 0.05).name('直射光').onChange((value) => { environment.sun.intensity = value; });
  sky.add(environment.parameters, 'ambientIntensity', 0, 3, 0.05).name('环境光').onChange((value) => { environment.ambient.intensity = value; });
  sky.add(environment.parameters, 'sunHeight', 4, 25, 0.1).name('太阳高度');
  sky.add(environment.parameters, 'sunX', -30, 10, 0.1).name('太阳左右').onChange(() => environment.update());
  sky.add(environment.parameters, 'sunZ', -60, -20, 0.1).name('太阳远近').onChange(() => environment.update());
  sky.add(environment.parameters, 'exposure', 0.5, 1.8, 0.01).name('曝光').onChange((value) => { renderer.toneMappingExposure = value; });

  const cloudFolder = gui.addFolder('云层');
  cloudFolder.add(clouds.parameters, 'opacity', 0, 1, 0.01).name('云层浓度');
  cloudFolder.add(clouds.parameters, 'drift', 0, 4, 0.01).name('流动速度');
  cloudFolder.add(clouds.parameters, 'deformation', 0, 1, 0.01).name('云朵形变');
  cloudFolder.add(clouds.parameters, 'scale', 0.65, 1.4, 0.01).name('云层范围');
  cloudFolder.add(clouds.parameters, 'height', -4, 8, 0.1).name('全部云片高度');
  cloudFolder.add(clouds.parameters, 'sunCloudHeight', 7, 15, 0.1).name('太阳下方云高度');

  const presets = {
    save: async () => {
      const data = {
        version: 1,
        createdAt: new Date().toISOString(),
        environment: {
          skyTop: environment.parameters.skyTop,
          skyHorizon: environment.parameters.skyHorizon,
          sunIntensity: environment.parameters.sunIntensity,
          ambientIntensity: environment.parameters.ambientIntensity,
          exposure: environment.parameters.exposure,
          sunHeight: environment.parameters.sunHeight,
          sunX: environment.parameters.sunX,
          sunZ: environment.parameters.sunZ,
        },
        clouds: { ...clouds.parameters },
      };
      try {
        const response = await fetch('/api/sky-presets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || '保存失败');
        saveController.name('已保存：' + result.preset.id);
      } catch (error) {
        console.error('天空方案保存失败', error);
        saveController.name('保存失败，请确认开发服务器已重启');
      }
    },
  };
  const presetFolder = gui.addFolder('保存天空方案');
  const saveController = presetFolder.add(presets, 'save').name('保存当前方案');

  const cameraFolder = gui.addFolder('摄影机');
  cameraFolder.add(cameraMotion.parameters, 'enabled').name('缓慢漂移');
  cameraFolder.add(cameraMotion.parameters, 'amount', 0.01, 0.2, 0.005).name('漂移幅度');
  cameraFolder.add(controls, 'autoRotate').name('自动环视');
  cameraFolder.add(controls, 'autoRotateSpeed', 0.1, 2, 0.05).name('环视速度');
  const subjectFolder = gui.addFolder('主体');
  const subjectSelection = { active: subjects.activeId };
  const subjectController = subjectFolder.add(subjectSelection, 'active', Object.fromEntries(subjects.subjects.map(({ id, label }) => [label, id])))
    .name('入镜主体').onChange((id) => {
      if (!subjects.select(id)) subjectSelection.active = subjects.activeId;
    });
  subjectFolder.open();
  const pageFolder = gui.addFolder('翻页');
  pageFolder.add({ previous: () => subjects.turnPage(-1) }, 'previous').name('上一页');
  pageFolder.add({ next: () => subjects.turnPage(1) }, 'next').name('下一页');
  pageFolder.open();
  const bookFolder = gui.addFolder('书本动画');
  const librarySelection = { book: '', refresh: () => refreshBooks() };
  let libraryBooks = [];
  const libraryController = bookFolder.add(librarySelection, 'book', { '加载书单中…': '' })
    .name('选择书本').onChange((id) => {
      const book = libraryBooks.find((item) => item.id === id);
      if (book && !subjects.setBookDefinition(book)) {
        librarySelection.book = subjects.getBookDefinition()?.id ?? '';
        libraryController.updateDisplay();
      }
      subjectSelection.active = subjects.activeId;
      subjectController.updateDisplay();
    });
  async function refreshBooks() {
    try {
      libraryBooks = await loadBooks();
      const selected = librarySelection.book;
      libraryController.options(Object.fromEntries([
        ['请选择一本书', ''],
        ...libraryBooks.map((book) => [book.name, book.id]),
      ]));
      librarySelection.book = libraryBooks.some((book) => book.id === selected) ? selected : '';
      libraryController.updateDisplay();
      const current = libraryBooks.find((book) => book.id === librarySelection.book);
      if (current) subjects.setDefaultBookDefinition(current);
      else if (!subjects.getBookDefinition() && libraryBooks[0]) subjects.setDefaultBookDefinition(libraryBooks[0]);
    } catch (error) {
      console.warn('[books] Studio 书单加载失败', error);
    }
  }
  bookFolder.add(librarySelection, 'refresh').name('刷新书单');
  window.addEventListener('focus', refreshBooks);
  refreshBooks();
  const bookSelection = { size: 'standard', pageLayout: 'fit', cover: 'perforated', previewPose: 'pages' };
  bookFolder.add(bookSelection, 'size', Object.fromEntries(Object.entries(BOOK_SIZES).map(([id, size]) => [size.name, id])))
    .name('书本尺寸').onChange((id) => {
      if (!subjects.setBookSize(id)) bookSelection.size = subjects.getBook()?.size ?? 'standard';
      subjectSelection.active = subjects.activeId;
      subjectController.updateDisplay();
    });
  bookFolder.add(bookSelection, 'pageLayout', Object.fromEntries(Object.entries(BOOK_PAGE_LAYOUTS).map(([id, layout]) => [layout.name, id])))
    .name('内页排版').onChange((id) => subjects.setBookPageLayout(id));
  const poseController = bookFolder.add(bookSelection, 'previewPose', { '查看内页': 'pages', '查看封面': 'cover' })
    .name('预览姿态').onChange((pose) => {
      subjects.setBookPreviewPose(pose);
      subjectSelection.active = subjects.activeId;
      subjectController.updateDisplay();
    });
  bookFolder.add(bookSelection, 'cover', Object.fromEntries(Object.entries(BOOK_COVERS).map(([id, cover]) => [cover.name, id])))
    .name('封面图案').onChange((id) => {
      subjects.setBookCover(id);
      bookSelection.previewPose = 'cover';
      poseController.updateDisplay();
      subjectSelection.active = subjects.activeId;
      subjectController.updateDisplay();
    });
  bookFolder.add({ exit: () => subjects.getBook()?.exit() }, 'exit').name('合书并退场');
  const libraryLink = { open: () => { window.location.href = '/books.html'; } };
  bookFolder.add(libraryLink, 'open').name('打开书本工作台');
  const foldoutFolder = gui.addFolder('折页内容');
  const foldoutDraft = { id: foldoutContent.id, name: foldoutContent.name,
    panels: foldoutContent.panels.map((panel) => ({ ...panel })) };
  const foldoutSelection = { selected: foldoutDraft.id };
  let availableFoldouts = [];
  const foldoutControllers = [];
  const applyFoldout = () => subjects.setFoldoutContent(foldoutDraft);
  const selectFoldout = foldoutFolder.add(foldoutSelection, 'selected', { [foldoutDraft.name]: foldoutDraft.id })
    .name('选择折页').onChange((id) => {
      const chosen = availableFoldouts.find((item) => item.id === id);
      if (!chosen) return;
      foldoutDraft.id = chosen.id;
      foldoutDraft.name = chosen.name;
      foldoutDraft.panels.forEach((panel, index) => Object.assign(panel, chosen.panels[index]));
      foldoutControllers.forEach((controller) => controller.updateDisplay());
      applyFoldout();
    });
  foldoutControllers.push(foldoutFolder.add(foldoutDraft, 'name').name('折页名称'));
  foldoutDraft.panels.forEach((panel, index) => {
    const folder = foldoutFolder.addFolder(`第 ${index + 1} 段`);
    foldoutControllers.push(folder.add(panel, 'title').name('标题').onChange(applyFoldout));
    foldoutControllers.push(folder.add(panel, 'body').name('正文').onChange(applyFoldout));
    folder.close();
  });
  async function refreshFoldouts() {
    try {
      availableFoldouts = await loadFoldouts();
      selectFoldout.options(Object.fromEntries([
        ['请选择折页', ''], ...availableFoldouts.map((item) => [item.name, item.id]),
      ]));
      foldoutSelection.selected = availableFoldouts.some((item) => item.id === foldoutDraft.id) ? foldoutDraft.id : '';
      selectFoldout.updateDisplay();
    } catch (error) { console.warn('[foldout] 刷新折页失败', error); }
  }
  foldoutFolder.add({ new: () => {
    foldoutDraft.id = '';
    foldoutDraft.name = '新折页';
    foldoutDraft.panels.forEach((panel) => { panel.title = ''; panel.body = ''; });
    foldoutSelection.selected = '';
    selectFoldout.updateDisplay();
    foldoutControllers.forEach((controller) => controller.updateDisplay());
    applyFoldout();
  } }, 'new').name('新建折页');
  const foldoutActions = {
    save: async () => {
      try {
        const saved = await saveFoldout(foldoutDraft);
        foldoutDraft.id = saved.id;
        await refreshFoldouts();
        foldoutSave.name(`已保存：${saved.name}`);
      } catch (error) { foldoutSave.name(`保存失败：${error.message}`); }
    },
    publish: async () => {
      try {
        const saved = await saveFoldout(foldoutDraft);
        foldoutDraft.id = saved.id;
        const version = await publishFoldout(saved.id);
        await refreshFoldouts();
        foldoutPublish.name(`已发布 v${version.version}`);
      } catch (error) { foldoutPublish.name(`发布失败：${error.message}`); }
    },
  };
  const foldoutSave = foldoutFolder.add(foldoutActions, 'save').name('保存折页内容');
  const foldoutPublish = foldoutFolder.add(foldoutActions, 'publish').name('发布固定版本');
  foldoutFolder.add({ refresh: refreshFoldouts }, 'refresh').name('刷新折页列表');
  refreshFoldouts();
  const sceneFolder = gui.addFolder('场景方案');
  const sceneState = { id: sceneDraft.id, name: sceneDraft.name };
  const scenePicker = sceneFolder.add(sceneState, 'id', { [sceneDraft.name]: sceneDraft.id })
    .name('选择场景').onChange((id) => {
      if (id) window.location.href = `/studio?scene=${encodeURIComponent(id)}`;
    });
  sceneFolder.add(sceneState, 'name').name('场景名称');
  async function refreshScenes() {
    try {
      const scenes = await listScenes();
      scenePicker.options(Object.fromEntries([['新场景', ''], ...scenes.map((item) => [item.name, item.id])]));
      scenePicker.updateDisplay();
    } catch (error) { console.warn('[scene] 场景列表加载失败', error); }
  }
  async function saveCurrentScene() {
        const views = subjects.getCameraViews();
        views[subjects.activeId] = { position: camera.position.toArray(),
          target: controls.target.toArray() };
        const refs = sceneDraft.refs.filter((ref) => !['book-content', 'foldout-content'].includes(ref.slot));
        if (foldoutDraft.id) refs.push({ slot: 'foldout-content', assetId: foldoutDraft.id });
        const bookId = subjects.getBookDefinition()?.id;
        if (bookId) refs.push({ slot: 'book-content', assetId: bookId });
        const saved = await saveScene({ id: sceneState.id || undefined, name: sceneState.name,
          sceneType: sceneDraft.sceneType, refs,
          config: { environment: { ...environment.parameters }, clouds: { ...clouds.parameters },
            camera: { autoRead: false, views, controls: { minDistance: controls.minDistance, maxDistance: controls.maxDistance,
              minPolarAngle: controls.minPolarAngle, maxPolarAngle: controls.maxPolarAngle,
              minAzimuthAngle: controls.minAzimuthAngle, maxAzimuthAngle: controls.maxAzimuthAngle,
              enablePan: controls.enablePan } }, initialSubject: subjects.activeId } });
        sceneState.id = saved.id;
        await refreshScenes();
        sceneSave.name(`已保存：${saved.name}`);
        return saved;
  }
  const sceneActions = {
    new: () => { sceneState.id = ''; sceneState.name = '新天空场景'; scenePicker.updateDisplay(); },
    save: async () => {
      try { await saveCurrentScene(); }
      catch (error) { sceneSave.name(`保存失败：${error.message}`); }
    },
    publish: async () => {
      try {
        const saved = await saveCurrentScene();
        const version = await publishScene(saved.id);
        scenePublish.name(`已发布场景 v${version.version}`);
      } catch (error) { scenePublish.name(`发布失败：${error.message}`); }
    },
  };
  sceneFolder.add(sceneActions, 'new').name('新建场景方案');
  const sceneSave = sceneFolder.add(sceneActions, 'save').name('保存当前场景');
  const scenePublish = sceneFolder.add(sceneActions, 'publish').name('发布固定版本');
  sceneFolder.add({ refresh: refreshScenes }, 'refresh').name('刷新场景列表');
  refreshScenes();
  sky.open();
  cloudFolder.open();
  return {
    destroy() { window.removeEventListener('focus', refreshBooks); gui.destroy(); cameraMotion.dispose(); },
  };
}
