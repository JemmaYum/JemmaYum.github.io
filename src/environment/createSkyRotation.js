import * as THREE from 'three';

// Colors stay in the saved library; these values tune the light and cloud motion
// for each color pair without changing the user's saved presets.
const SCENES = [
  { id: 'A4C3E5-5D5681-01', ambientIntensity: 1.72, exposure: 0.91, sunHeight: 9.6, sunX: -17.2, drift: 1.82, opacity: 0.48, deformation: 0.44, scale: 1.05, height: -2.6 },
  { id: 'FFFFFF-8EA49A-01', ambientIntensity: 1.86, exposure: 0.78, sunHeight: 10.8, sunX: -8.4, drift: 2.06, opacity: 0.37, deformation: 0.39, scale: 0.94, height: -3.2 },
  { id: 'F2DFB5-868D6D-01', ambientIntensity: 1.62, exposure: 0.82, sunHeight: 7.1, sunX: 5.8, drift: 2.32, opacity: 0.55, deformation: 0.57, scale: 1.14, height: -2.2 },
  { id: 'F2B9B5-6D6E8D-01', ambientIntensity: 1.78, exposure: 0.88, sunHeight: 5.9, sunX: -2.6, drift: 2.48, opacity: 0.61, deformation: 0.63, scale: 1.21, height: -1.9 },
  { id: 'CBA4E5-6D7D8D-01', ambientIntensity: 1.55, exposure: 0.96, sunHeight: 8.4, sunX: -20.1, drift: 1.94, opacity: 0.42, deformation: 0.49, scale: 0.89, height: -3.7 },
];
const HOLD_SECONDS = 42;
const FADE_SECONDS = 14;
const NUMERIC = ['ambientIntensity', 'exposure', 'sunHeight', 'sunX', 'drift', 'opacity', 'deformation', 'scale', 'height'];

export async function createSkyRotation({ environment, clouds, renderer }) {
  const response = await fetch('/sky-presets.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('天空预设加载失败');
  const library = await response.json();
  const byId = new Map((library.presets ?? []).map((preset) => [preset.id, preset]));
  const scenes = SCENES.map((scene) => {
    const saved = byId.get(scene.id);
    if (!saved?.environment?.skyTop || !saved.environment.skyHorizon) return null;
    return {
      ...scene,
      sunZ: saved.environment.sunZ ?? environment.parameters.sunZ,
      sunCloudHeight: saved.clouds?.sunCloudHeight ?? clouds.parameters.sunCloudHeight,
      top: new THREE.Color(saved.environment.skyTop),
      horizon: new THREE.Color(saved.environment.skyHorizon),
    };
  }).filter(Boolean);
  if (!scenes.length) return { update() {} };
  let elapsed = 0;
  const cycle = HOLD_SECONDS + FADE_SECONDS;
  function update(delta) {
    elapsed += Math.max(0, delta);
    const slot = Math.floor(elapsed / cycle);
    const current = scenes[slot % scenes.length];
    const next = scenes[(slot + 1) % scenes.length];
    const phase = elapsed % cycle;
    const raw = Math.max(0, Math.min(1, (phase - HOLD_SECONDS) / FADE_SECONDS));
    const blend = raw * raw * (3 - 2 * raw);
    environment.sky.material.uniforms.topColor.value.lerpColors(current.top, next.top, blend);
    environment.sky.material.uniforms.horizonColor.value.lerpColors(current.horizon, next.horizon, blend);
    for (const key of NUMERIC) {
      const value = THREE.MathUtils.lerp(current[key], next[key], blend);
      if (key === 'ambientIntensity') environment.parameters.ambientIntensity = environment.ambient.intensity = value;
      else if (key === 'exposure') environment.parameters.exposure = renderer.toneMappingExposure = value;
      else if (key === 'sunHeight' || key === 'sunX') environment.parameters[key] = value;
      else clouds.parameters[key] = value;
    }
    environment.parameters.sunZ = THREE.MathUtils.lerp(current.sunZ, next.sunZ, blend);
    clouds.parameters.sunCloudHeight = THREE.MathUtils.lerp(current.sunCloudHeight, next.sunCloudHeight, blend);
  }
  update(0);
  return { update };
}
