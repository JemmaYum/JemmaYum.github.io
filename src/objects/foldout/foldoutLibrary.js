import { FOLDOUT_CONTENT } from './foldoutContent.js';

export async function loadFoldouts() {
  const response = await fetch('/api/foldouts', { cache: 'no-store' });
  if (!response.ok) throw new Error('折页内容加载失败');
  return (await response.json()).foldouts ?? [];
}

export async function loadDefaultFoldout(id = FOLDOUT_CONTENT.id) {
  try {
    const foldouts = await loadFoldouts();
    return foldouts.find((item) => item.id === id) ?? foldouts.find((item) => item.id === FOLDOUT_CONTENT.id) ?? foldouts[0] ?? FOLDOUT_CONTENT;
  } catch (error) {
    console.warn('[foldout] 使用代码中的初始内容', error);
    return FOLDOUT_CONTENT;
  }
}

export async function saveFoldout(foldout) {
  const response = await fetch('/api/foldouts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(foldout),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '折页保存失败');
  return result.foldout;
}

export async function publishFoldout(id) {
  const response = await fetch(`/api/foldouts/${encodeURIComponent(id)}/publish`, { method: 'POST' });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '折页发布失败');
  return result.version;
}
