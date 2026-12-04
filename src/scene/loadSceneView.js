import * as THREE from 'three';
import { createScene } from './createScene.js';
import { createCamera } from '../camera/createCamera.js';
import { createRenderer } from '../renderer/createRenderer.js';
import { createEnvironment } from '../environment/createEnvironment.js';
import { createCloudLayer } from '../objects/createCloudLayer.js';
import { createSubjectManager } from './createSubjectManager.js';
import { loadBookLibrary } from '../objects/book/bookLibrary.js';
import { loadDefaultFoldout } from '../objects/foldout/foldoutLibrary.js';
import { ABOUT_ME_CONTENT } from '../objects/foldout/aboutMeContent.js';
import { prepareAboutMe } from '../objects/foldout/prepareAboutMe.js';
import { DEFAULT_SCENE } from './sceneConfig.js';
import { loadInitialScene } from './sceneLibrary.js';

// Shared entry for the display page, Studio, and future scene consumers.
export async function loadSceneView({ host, preview = false, foldoutPreview = false, bundle } = {}) {
  if (!host) throw new Error('缺少场景容器');
  const resolved = bundle ?? await loadInitialScene();
  const sceneDraft = resolved.scene;
  const config = sceneDraft.config ?? DEFAULT_SCENE.config;
  const cameraConfig = config.camera ?? DEFAULT_SCENE.config.camera;
  const refs = sceneDraft.refs ?? [];
  const asset = (slot) => resolved.assetsBySlot?.[slot]?.data;
  const ref = (slot) => refs.find((item) => item.slot === slot);

  const foldoutAsset = asset('foldout-content');
  const foldoutManifest = await fetch('/about/foldout/manifest.json', { cache: 'no-store' })
    .then((response) => response.ok ? response.json() : Promise.reject(new Error('折页纹理清单未生成')));
  const foldoutContent = { ...prepareAboutMe(ABOUT_ME_CONTENT), pages: foldoutManifest.pages };
  const bookAsset = asset('book-content');
  const bookRef = ref('book-content');
  const book = bookAsset?.book ?? bookAsset ?? (bookRef
    ? (await loadBookLibrary()).find((item) => item.id === bookRef.assetId) : null);
  if (bookRef && !book) throw new Error(`书本资产不存在：${bookRef.assetId}`);

  const scene = createScene();
  const camera = createCamera();
  const renderer = createRenderer();
  host.appendChild(renderer.domElement);
  const environment = createEnvironment(scene, camera, host);
  const clouds = createCloudLayer(scene);
  Object.assign(environment.parameters, config.environment ?? {});
  Object.assign(clouds.parameters, config.clouds ?? {});
  environment.sky.material.uniforms.topColor.value.set(environment.parameters.skyTop);
  environment.sky.material.uniforms.horizonColor.value.set(environment.parameters.skyHorizon);
  environment.sun.intensity = environment.parameters.sunIntensity;
  environment.ambient.intensity = environment.parameters.ambientIntensity;
  renderer.toneMappingExposure = environment.parameters.exposure;
  environment.update();

  const readingLight = new THREE.DirectionalLight('#fff7e9', 1.15);
  readingLight.position.set(0, 2, 5);
  camera.add(readingLight);
  scene.add(camera);
  const controls = environment.controls;
  controls.target.set(0, 0.15, -0.5);
  Object.assign(controls, DEFAULT_SCENE.config.camera.controls, cameraConfig.controls ?? {});
  controls.update();
  const subjects = createSubjectManager({ scene, camera, controls, preview, foldoutContent, foldoutPreview,
    cameraViews: cameraConfig.views, cameraAutoRead: cameraConfig.autoRead !== false });
  if (book) subjects.setDefaultBookDefinition(book);
  if (config.initialSubject && config.initialSubject !== subjects.activeId) subjects.select(config.initialSubject);

  return { bundle: resolved, sceneDraft, scene, camera, renderer, environment, clouds,
    controls, subjects, foldoutContent, readingLight };
}

