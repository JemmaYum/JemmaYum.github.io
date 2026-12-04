import { ENVIRONMENT_BASE } from '../environment/environmentBase.js';
import { ABOUT_ME_CONTENT } from '../objects/foldout/aboutMeContent.js';

export const DEFAULT_SCENE = {
  id: 'scene-sky-main',
  name: '天空中的书与折页',
  sceneType: 'sky',
  config: {
    environment: { ...ENVIRONMENT_BASE.defaults.environment },
    clouds: { ...ENVIRONMENT_BASE.defaults.clouds },
    camera: {
      autoRead: true,
      views: {
        foldout: { position: [0, 0.65, 12.5], target: [0, 0.15, -0.5] },
        book: { position: [0.2, 3.5, 13.5], target: [0.2, 2.9, 1] },
      },
      controls: { minDistance: 5, maxDistance: 22,
        minPolarAngle: Math.PI / 2 - 0.3, maxPolarAngle: Math.PI / 2 + 0.18,
        minAzimuthAngle: -0.45, maxAzimuthAngle: 0.45, enablePan: false },
    },
    initialSubject: 'foldout',
  },
  refs: [
    { slot: 'environment-base', assetId: 'environment-base-sky' },
    { slot: 'foldout-base', assetId: 'foldout-base-procedural' },
    { slot: 'foldout-content', assetId: ABOUT_ME_CONTENT.id },
    { slot: 'book-base', assetId: 'book-base-procedural' },
  ],
};
