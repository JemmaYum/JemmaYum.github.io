import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { openStore } from './storage.js';
import { validateBook } from './validateBook.js';

const root = resolve(import.meta.dirname, '..');
const port = Number(process.env.PORT || 4174);
const host = process.env.HOST || '127.0.0.1';
const store = await openStore(root);
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml' };

function reply(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}
async function body(req, limit = 200000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('请求数据过大');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function image(req) {
  const type = req.headers['content-type'];
  const extension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[type];
  if (!extension) throw new Error('请选择 PNG、JPEG 或 WebP 图片');
  const bytes = await body(req, 10 * 1024 * 1024);
  const valid = type === 'image/png' ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : type === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!valid) throw new Error('图片文件无效');
  return { bytes, extension };
}
async function serveFile(res, pathname) {
  const relative = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (relative.split(/[\\/]/).some((part) => part === '..')) return reply(res, 403, { error: 'Forbidden' });
  for (const base of [resolve(root, 'public'), resolve(root, 'dist')]) {
    const file = resolve(base, relative || 'index.html');
    if (!file.startsWith(`${base}${sep}`)) continue;
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) continue;
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
    return;
  }
  reply(res, 404, { error: 'Not found' });
}
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    if (path === '/api/assets') {
      if (req.method !== 'GET') return reply(res, 405, { error: 'Method not allowed' });
      const type = url.searchParams.get('type') || undefined;
      const status = url.searchParams.get('status') || 'active';
      if (!['active', 'archived', 'all'].includes(status)) return reply(res, 400, { error: '无效的资产状态' });
      return reply(res, 200, { assets: store.listAssets({ type, status: status === 'all' ? null : status }) });
    }
    const versionRoute = /^\/api\/assets\/([^/]+)\/versions(?:\/(\d+))?$/.exec(path);
    if (versionRoute) {
      if (req.method !== 'GET') return reply(res, 405, { error: 'Method not allowed' });
      const id = decodeURIComponent(versionRoute[1]);
      if (!store.getAsset(id)) return reply(res, 404, { error: '找不到指定资产' });
      if (!versionRoute[2]) return reply(res, 200, { versions: store.listAssetVersions(id) });
      const version = store.getAssetVersion(id, Number(versionRoute[2]));
      return version ? reply(res, 200, { version }) : reply(res, 404, { error: '找不到指定版本' });
    }
    const publishRoute = /^\/api\/books\/([^/]+)\/publish$/.exec(path);
    if (publishRoute) {
      if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed' });
      return reply(res, 200, { version: await store.publishBook(decodeURIComponent(publishRoute[1])) });
    }
    if (path.startsWith('/api/assets/')) {
      if (req.method !== 'GET') return reply(res, 405, { error: 'Method not allowed' });
      const id = decodeURIComponent(path.slice('/api/assets/'.length));
      const asset = store.getAsset(id);
      return asset ? reply(res, 200, { asset }) : reply(res, 404, { error: '找不到指定资产' });
    }
    if (path === '/api/books') {
      if (req.method === 'GET') return reply(res, 200, { version: 1, books: store.listBooks() });
      if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed' });
      const book = await store.saveBook(validateBook(JSON.parse((await body(req)).toString())));
      return reply(res, 200, { book });
    }
    if (path === '/api/foldouts') {
      if (req.method === 'GET') return reply(res, 200, { foldouts: store.listFoldouts() });
      if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed' });
      return reply(res, 200, { foldout: store.saveFoldout(JSON.parse((await body(req)).toString())) });
    }
    if (path === '/api/scenes') {
      if (req.method === 'GET') return reply(res, 200, { scenes: store.listScenes() });
      if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed' });
      return reply(res, 200, { scene: store.saveScene(JSON.parse((await body(req)).toString())) });
    }
    const scenePublishRoute = /^\/api\/scenes\/([^/]+)\/publish$/.exec(path);
    if (scenePublishRoute) {
      if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed' });
      return reply(res, 200, { version: store.publishScene(decodeURIComponent(scenePublishRoute[1])) });
    }
    const sceneVersionRoute = /^\/api\/scenes\/([^/]+)\/versions\/(\d+)\/resolve$/.exec(path);
    if (sceneVersionRoute) {
      if (req.method !== 'GET') return reply(res, 405, { error: 'Method not allowed' });
      const bundle = store.getSceneVersionBundle(decodeURIComponent(sceneVersionRoute[1]), Number(sceneVersionRoute[2]));
      return bundle ? reply(res, 200, bundle) : reply(res, 404, { error: '找不到指定场景版本' });
    }
    const sceneBundleRoute = /^\/api\/scenes\/([^/]+)\/resolve$/.exec(path);
    if (sceneBundleRoute) {
      if (req.method !== 'GET') return reply(res, 405, { error: 'Method not allowed' });
      const bundle = store.getSceneBundle(decodeURIComponent(sceneBundleRoute[1]));
      return bundle ? reply(res, 200, bundle) : reply(res, 404, { error: '找不到指定场景' });
    }
    const sceneRoute = /^\/api\/scenes\/([^/]+)$/.exec(path);
    if (sceneRoute) {
      if (req.method !== 'GET') return reply(res, 405, { error: 'Method not allowed' });
      const scene = store.getScene(decodeURIComponent(sceneRoute[1]));
      return scene ? reply(res, 200, { scene }) : reply(res, 404, { error: '找不到指定场景' });
    }
    const foldoutPublish = /^\/api\/foldouts\/([^/]+)\/publish$/.exec(path);
    if (foldoutPublish) {
      if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed' });
      return reply(res, 200, { version: store.publishFoldout(decodeURIComponent(foldoutPublish[1])) });
    }
    if (path === '/api/sky-presets') {
      if (req.method === 'GET') return reply(res, 200, { presets: store.listSkyPresets() });
      if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed' });
      return reply(res, 200, { preset: await store.saveSkyPreset(JSON.parse((await body(req)).toString())) });
    }
    if (path === '/api/book-page' || path === '/api/book-cover') {
      if (req.method !== 'POST') return reply(res, 405, { error: 'Method not allowed' });
      const id = url.searchParams.get('book');
      const book = store.listBooks().find((item) => item.id === id);
      const page = Number(url.searchParams.get('page'));
      if (!book || (path === '/api/book-page' && (!Number.isInteger(page) || page < 0 || page >= book.pageCount))) throw new Error('无效的书本或页码');
      const { bytes, extension } = await image(req);
      const kind = path === '/api/book-page' ? 'custom-pages' : 'custom-covers';
      const folder = resolve(root, 'public/assets/books', kind, id);
      await mkdir(folder, { recursive: true });
      const filename = path === '/api/book-page' ? `page-${String(page + 1).padStart(2, '0')}-${randomUUID()}.${extension}` : `cover-${randomUUID()}.${extension}`;
      await writeFile(resolve(folder, filename), bytes);
      const imageUrl = `/assets/books/${kind}/${id}/${filename}`;
      if (path === '/api/book-page') await store.setPage(id, page, imageUrl);
      else await store.setCover(id, imageUrl);
      return reply(res, 200, { ...(path === '/api/book-page' ? { page } : {}), url: imageUrl });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply(res, 405, { error: 'Method not allowed' });
    if (path === '/studio' || path === '/studio/' || path === '/books' || path === '/books/') {
      res.writeHead(302, { Location: `${path.replace(/\/$/, '')}.html` }); res.end(); return;
    }
    await serveFile(res, path);
  } catch (error) { reply(res, 400, { error: error.message }); }
});
server.listen(port, host, () => console.log(`OMNIA API listening at http://${host}:${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => { store.close(); process.exit(0); }));
