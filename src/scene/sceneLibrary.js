import { DEFAULT_SCENE } from './sceneConfig.js';

export async function loadScene(id = DEFAULT_SCENE.id, version = null) {
  const path = version == null ? `/api/scenes/${encodeURIComponent(id)}/resolve`
    : `/api/scenes/${encodeURIComponent(id)}/versions/${version}/resolve`;
  const response = await fetch(path, { cache: 'no-store' });
  if (!response.ok) throw new Error('场景方案加载失败');
  return await response.json();
}

export async function loadInitialScene() {
  const query = new URLSearchParams(location.search);
  const requested = query.get('scene') || DEFAULT_SCENE.id;
  const version = query.get('version');
  if (version !== null && !/^[1-9]\d*$/.test(version)) throw new Error('场景版本号无效');
  if (import.meta.env.PROD && !query.has('scene') && !query.has('version')) {
    return { scene: DEFAULT_SCENE, assetsBySlot: {} };
  }
  try { return await loadScene(requested, version === null ? null : Number(version)); }
  catch (error) {
    if (query.has('scene') || query.has('version')) throw error;
    console.warn('[scene] 使用代码中的初始场景', error);
    return { scene: DEFAULT_SCENE, assetsBySlot: {} };
  }
}

export async function listScenes() {
  const response = await fetch('/api/scenes', { cache: 'no-store' });
  if (!response.ok) throw new Error('场景列表加载失败');
  return (await response.json()).scenes ?? [];
}

export async function saveScene(scene) {
  const response = await fetch('/api/scenes', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(scene),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '场景保存失败');
  return result.scene;
}

export async function publishScene(id) {
  const response = await fetch(`/api/scenes/${encodeURIComponent(id)}/publish`, { method: 'POST' });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '场景发布失败');
  return result.version;
}
