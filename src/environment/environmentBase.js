// Shared sky and cloud implementation defaults. Saved environment presets hold
// their own adjustable values; camera and subject placement belong to scenes.
export const ENVIRONMENT_BASE = {
  id: 'environment-base-sky',
  name: '程序化天空与云层基础环境',
  renderer: 'threejs-procedural-sky-clouds',
  sky: {
    radius: 140,
    widthSegments: 48,
    heightSegments: 32,
    topColor: '#729fce',
    horizonColor: '#e9f5ff',
    lowerColor: '#d4e8f5',
    sunColor: '#fff3dc',
    turbidity: 0.75,
    rayleigh: 0.8,
  },
  lighting: {
    ambientSky: '#e7f4ff', ambientGround: '#b5c7db', ambientIntensity: 1.35,
    sunColor: '#fff1d6', sunIntensity: 2.1,
    sunSpriteColor: '#fff4e1', sunSpriteOpacity: 0.8,
  },
  defaults: {
    environment: { sunIntensity: 2.1, ambientIntensity: 1.35, exposure: 1.12,
      sunHeight: 14, sunX: -17, sunZ: -45, skyTop: '#729fce', skyHorizon: '#e9f5ff' },
    clouds: { opacity: 0.82, drift: 0.55, deformation: 0.38,
      scale: 1, height: 0, sunCloudHeight: 10.8 },
  },
  cloudSeed: 1042,
  cloudBanks: [
    { name: '远景薄云', x: 1, y: 5.4, z: -48, width: 43, height: 4.2, count: 7, color: '#eaf5ff',
      widthMin: 0.7, widthMax: 1.2, heightMin: 0.55, heightMax: 0.9, opacity: 0.42, driftOffset: 13, followsSun: false },
    { name: '中远景云层', x: 8, y: 3.1, z: -34, width: 34, height: 6.8, count: 8, color: '#f1f8ff',
      widthMin: 0.52, widthMax: 0.96, heightMin: 0.62, heightMax: 1.08, opacity: 0.58, driftOffset: 8.5, followsSun: false },
    { name: '太阳下方云层', x: -15.2, y: 10.8, z: -38, width: 21, height: 6.0, count: 8, color: '#eef7ff',
      widthMin: 0.34, widthMax: 0.78, heightMin: 0.42, heightMax: 0.92, opacity: 0.82, driftOffset: 5.5, followsSun: true },
    { name: '近景蓬松云', x: -3.5, y: 0.3, z: -12, width: 23, height: 8.2, count: 9, color: '#ffffff',
      widthMin: 0.24, widthMax: 0.58, heightMin: 0.45, heightMax: 1.0, opacity: 0.9, driftOffset: 0, followsSun: false },
  ],
};
