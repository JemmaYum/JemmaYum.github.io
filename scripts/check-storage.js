import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { openStore } from '../server/storage.js';

const root = await mkdtemp(join(tmpdir(), 'omnia-storage-'));
if (!resolve(root).startsWith(`${resolve(tmpdir())}${sep}`)) throw new Error('Temporary path escaped the temp directory');
let store;
try {
  await mkdir(join(root, 'public'));
  await writeFile(join(root, 'public/books.json'), JSON.stringify({ version: 1, books: [{
    id: 'original-journal', name: '原版手帐', size: 'standard', cover: 'perforated',
    preset: 'journal', pageCount: 2, pages: [], legacyPages: true,
  }] }));
  await writeFile(join(root, 'public/book-pages.json'), JSON.stringify({ pages: { 1: '/assets/books/custom-pages/old.png' } }));
  await writeFile(join(root, 'public/sky-presets.json'), JSON.stringify({ presets: [{
    id: 'OLD-01', name: '旧天空', colorCode: 'OLD', version: 1,
    environment: { skyTop: '#ffffff' }, clouds: { opacity: 0.5 },
  }] }));
  store = await openStore(root);
  assert.equal(store.getAsset('foldout-base-procedural').subtype, 'procedural-foldout-base');
  assert.equal(store.getAsset('foldout-introduction').type, 'foldout');
  assert.equal(store.getAssetVersion('foldout-introduction', 1).payload.content.panels.length, 8);
  assert.equal(store.listFoldouts()[0].panels.length, 8);
  const editedFoldout = store.saveFoldout({ ...store.listFoldouts()[0], name: '修改后的折页' });
  const foldoutVersion = store.publishFoldout(editedFoldout.id);
  assert.equal(foldoutVersion.payload.content.name, '修改后的折页');
  assert.equal(foldoutVersion.payload.baseAppearance.assetId, 'foldout-base-procedural');
  assert.equal(store.getAsset('environment-base-sky').subtype, 'procedural-sky-base');
  assert.equal(store.listSkyPresets()[0].baseEnvironment.assetId, 'environment-base-sky');
  const initialScene = store.getScene('scene-sky-main');
  assert.equal(initialScene.sceneType, 'sky');
  assert.equal(initialScene.refs.some((ref) => ref.slot === 'foldout-content'), true);
  assert.equal(store.getSceneBundle('scene-sky-main').assetsBySlot['foldout-content'].data.panels.length, 8);
  const savedScene = store.saveScene({ ...initialScene, name: '更新的天空场景' });
  assert.equal(savedScene.name, '更新的天空场景');
  assert.equal(store.listBooks().length, 1);
  assert.equal(store.listBooks()[0].pages[1], '/assets/books/custom-pages/old.png');
  assert.equal(store.listBooks()[0].pageLayout, 'fit');
  assert.equal(store.listBooks()[0].palette.paper, '#f4f0e7');
  assert.equal(store.listSkyPresets().length, 1);
  const book = await store.saveBook({ name: '新书', size: 'large', cover: 'orbit', preset: 'blue',
    pageCount: 2, pages: [null, null], ribbonColor: '#123456', ribbonLength: 0.4,
    pageLayout: 'spread', palette: { cover: '#123456', paper: '#eeeeee', edge: '#dddddd', ink: '#222222' } });
  await store.setPage(book.id, 0, '/assets/books/custom-pages/new.png');
  await store.setCover(book.id, '/assets/books/custom-covers/new.png');
  await mkdir(join(root, 'public/assets/books/custom-pages'), { recursive: true });
  await mkdir(join(root, 'public/assets/books/custom-covers'), { recursive: true });
  await writeFile(join(root, 'public/assets/books/custom-pages/new.png'), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  await writeFile(join(root, 'public/assets/books/custom-covers/new.png'), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const published = await store.publishBook(book.id);
  assert.equal(published.version, 1);
  assert.equal(published.payload.baseAppearance.assetId, 'book-base-procedural');
  assert.equal(store.getAsset('book-base-procedural').type, 'model');
  assert.equal(published.payload.book.pages[0].startsWith('/assets/versions/books/'), true);
  assert.equal(published.payload.files.length, 2);
  assert.equal(store.listAssetVersions(book.id).length, 1);
  await store.saveBook({ ...store.listBooks().find((item) => item.id === book.id), name: '改名后的草稿' });
  assert.equal(store.getAssetVersion(book.id, 1).payload.book.name, '新书');
  assert.throws(() => store.publishScene('scene-sky-main'), /请先发布资产/);
  const sceneWithPublishedBook = store.saveScene({ ...store.getScene('scene-sky-main'), refs:
    store.getScene('scene-sky-main').refs.map((ref) => ref.slot === 'book-content'
      ? { slot: ref.slot, assetId: book.id, version: 1 } : ref) });
  const publishedScene = store.publishScene(sceneWithPublishedBook.id);
  assert.equal(publishedScene.version, 1);
  assert.equal(store.getSceneVersionBundle(sceneWithPublishedBook.id, 1).assetsBySlot['book-content'].data.book.name, '新书');
  store.saveScene({ ...sceneWithPublishedBook, name: '再次修改的场景草稿' });
  assert.equal(store.getAssetVersion(sceneWithPublishedBook.id, 1).payload.scene.name, '更新的天空场景');
  assert.equal(store.listBooks().find((item) => item.id === book.id).pages[0], '/assets/books/custom-pages/new.png');
  const sky = await store.saveSkyPreset({ environment: { skyTop: '#112233', skyHorizon: '#445566' }, clouds: {} });
  assert.equal(sky.id, '112233-445566-01');
  const snapshot = JSON.parse(await readFile(join(root, 'public/books.json'), 'utf8'));
  assert.equal(snapshot.books.length, 2);
  assert.equal(snapshot.books[1].coverImage, '/assets/books/custom-covers/new.png');
  assert.equal(snapshot.books[1].pageLayout, 'spread');
  assert.equal(snapshot.books[1].palette.cover, '#123456');
  store.close();
  store = await openStore(root);
  assert.equal(store.listBooks().length, 2);
  assert.equal(store.listSkyPresets().length, 2);
  console.log('Storage migration, writes, snapshots, and reopen passed');
} finally {
  store?.close();
  await rm(root, { recursive: true, force: true });
}
