import { DatabaseSync } from 'node:sqlite';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { JOURNAL_PAGES } from '../src/objects/book/bookConfig.js';
import { paletteFromPreset, layoutFromPreset } from '../src/objects/book/bookStyles.js';
import { BOOK_BASE_APPEARANCE } from '../src/objects/book/bookBaseAppearance.js';
import { FOLDOUT_BASE_APPEARANCE } from '../src/objects/foldout/foldoutBaseAppearance.js';
import { FOLDOUT_CONTENT } from '../src/objects/foldout/foldoutContent.js';
import { prepareAboutMe } from '../src/objects/foldout/prepareAboutMe.js';
import { ENVIRONMENT_BASE } from '../src/environment/environmentBase.js';
import { DEFAULT_SCENE } from '../src/scene/sceneConfig.js';

const readJson = async (path, fallback) => JSON.parse(await readFile(path, 'utf8').catch(() => JSON.stringify(fallback)));
const defaultPageUrl = (filename) => `/assets/pages/${encodeURIComponent(filename)}`;
async function writeSnapshot(path, value) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await rename(temporary, path);
}

export async function openStore(root = process.cwd()) {
  const dataDir = resolve(root, 'data');
  await mkdir(dataDir, { recursive: true });
  const db = new DatabaseSync(resolve(dataDir, 'omnia.sqlite'));
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, size TEXT NOT NULL, cover TEXT NOT NULL,
      preset TEXT NOT NULL, page_count INTEGER NOT NULL CHECK(page_count BETWEEN 1 AND 64),
      cover_image TEXT, ribbon_color TEXT, ribbon_length REAL NOT NULL,
      page_layout TEXT, palette_json TEXT, cover_windows_json TEXT, cover_material TEXT NOT NULL DEFAULT 'smooth', cover_text_json TEXT,
      legacy_pages INTEGER NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS book_pages (
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      page_index INTEGER NOT NULL, image_url TEXT, markdown TEXT,
      PRIMARY KEY (book_id, page_index)
    );
    CREATE TABLE IF NOT EXISTS sky_presets (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, color_code TEXT NOT NULL,
      created_at TEXT, version INTEGER NOT NULL, environment_json TEXT NOT NULL,
      clouds_json TEXT NOT NULL, sort_order INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS foldout_drafts (
      id TEXT PRIMARY KEY REFERENCES assets(id) ON DELETE RESTRICT,
      name TEXT NOT NULL,
      panels_json TEXT NOT NULL CHECK (json_valid(panels_json)),
      updated_at TEXT NOT NULL
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('book', 'foldout', 'environment', 'camera', 'motion', 'scene', 'media', 'model', 'material')),
      subtype TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL CHECK (length(trim(name)) > 0),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
      origin TEXT NOT NULL DEFAULT 'native' CHECK (origin IN ('native', 'legacy', 'imported')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS assets_type_status_name ON assets(type, status, name);
    CREATE TABLE IF NOT EXISTS asset_versions (
      asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
      version INTEGER NOT NULL CHECK (version > 0),
      schema_version INTEGER NOT NULL CHECK (schema_version > 0),
      payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
      content_sha256 TEXT NOT NULL CHECK (length(content_sha256) = 64),
      created_at TEXT NOT NULL,
      PRIMARY KEY (asset_id, version)
    );
    CREATE TABLE IF NOT EXISTS asset_files (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
      role TEXT NOT NULL,
      path TEXT NOT NULL UNIQUE,
      mime_type TEXT NOT NULL,
      byte_size INTEGER NOT NULL CHECK (byte_size >= 0),
      sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS asset_files_asset_role ON asset_files(asset_id, role);
    CREATE TABLE IF NOT EXISTS scene_drafts (
      id TEXT PRIMARY KEY REFERENCES assets(id) ON DELETE RESTRICT,
      scene_type TEXT NOT NULL,
      config_json TEXT NOT NULL CHECK (json_valid(config_json)),
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS scene_asset_refs (
      scene_id TEXT NOT NULL REFERENCES scene_drafts(id) ON DELETE CASCADE,
      slot TEXT NOT NULL,
      asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
      asset_version INTEGER,
      PRIMARY KEY (scene_id, slot),
      FOREIGN KEY (asset_id, asset_version) REFERENCES asset_versions(asset_id, version)
    );
    CREATE INDEX IF NOT EXISTS scene_asset_refs_asset ON scene_asset_refs(asset_id);
  `);
  const bookColumns = new Set(db.prepare('PRAGMA table_info(books)').all().map((column) => column.name));
  const pageColumns = new Set(db.prepare('PRAGMA table_info(book_pages)').all().map((column) => column.name));
  const skyColumns = new Set(db.prepare('PRAGMA table_info(sky_presets)').all().map((column) => column.name));
  if (!skyColumns.has('base_asset_id')) db.exec('ALTER TABLE sky_presets ADD COLUMN base_asset_id TEXT');
  if (!skyColumns.has('base_version')) db.exec('ALTER TABLE sky_presets ADD COLUMN base_version INTEGER');
  if (!pageColumns.has('markdown')) db.exec('ALTER TABLE book_pages ADD COLUMN markdown TEXT');
  if (!bookColumns.has('page_layout')) db.exec('ALTER TABLE books ADD COLUMN page_layout TEXT');
  if (!bookColumns.has('palette_json')) db.exec('ALTER TABLE books ADD COLUMN palette_json TEXT');
  if (!bookColumns.has('cover_windows_json')) db.exec('ALTER TABLE books ADD COLUMN cover_windows_json TEXT');
  if (!bookColumns.has('cover_material')) db.exec("ALTER TABLE books ADD COLUMN cover_material TEXT NOT NULL DEFAULT 'smooth'");
  if (!bookColumns.has('cover_text_json')) db.exec('ALTER TABLE books ADD COLUMN cover_text_json TEXT');
  const setLegacyStyle = db.prepare('UPDATE books SET page_layout = ?, palette_json = ? WHERE id = ?');
  db.prepare('SELECT id, preset, page_layout, palette_json FROM books WHERE page_layout IS NULL OR palette_json IS NULL')
    .all().forEach((book) => setLegacyStyle.run(
      book.page_layout ?? layoutFromPreset(book.preset),
      book.palette_json ?? JSON.stringify(paletteFromPreset(book.preset)), book.id,
    ));

  const writeBook = db.prepare(`INSERT INTO books
    (id, name, size, cover, preset, page_count, cover_image, ribbon_color, ribbon_length, page_layout, palette_json, cover_windows_json, cover_material, cover_text_json, legacy_pages, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, size=excluded.size, cover=excluded.cover,
    preset=excluded.preset, page_count=excluded.page_count, cover_image=excluded.cover_image,
    ribbon_color=excluded.ribbon_color, ribbon_length=excluded.ribbon_length,
    page_layout=excluded.page_layout, palette_json=excluded.palette_json,
    cover_windows_json=excluded.cover_windows_json, cover_material=excluded.cover_material,
    cover_text_json=excluded.cover_text_json,
    legacy_pages=excluded.legacy_pages, sort_order=excluded.sort_order`);
  const deletePages = db.prepare('DELETE FROM book_pages WHERE book_id = ?');
  const writePage = db.prepare('INSERT INTO book_pages (book_id, page_index, image_url, markdown) VALUES (?, ?, ?, ?)');
  const writeSky = db.prepare(`INSERT OR IGNORE INTO sky_presets
    (id, name, color_code, created_at, version, environment_json, clouds_json, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);

  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = work(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function insertBook(book, order) {
    writeBook.run(book.id, book.name, book.size, book.cover, book.preset, book.pageCount,
      book.coverImage ?? null, book.ribbonColor ?? null, book.ribbonLength ?? 1.22 / 3.72,
      book.pageLayout ?? layoutFromPreset(book.preset),
      JSON.stringify({ ...paletteFromPreset(book.preset), ...book.palette }),
      JSON.stringify(book.coverWindows ?? {}),
      book.coverMaterial ?? 'smooth',
      JSON.stringify(book.coverText ?? {}),
      book.legacyPages ? 1 : 0, order);
    deletePages.run(book.id);
    Array.from({ length: book.pageCount }, (_, index) => book.pages?.[index] ?? null)
      .forEach((url, index) => writePage.run(book.id, index, url, book.pageMarkdown?.[index] ?? null));
  }
  function listBooks() {
    return db.prepare('SELECT * FROM books ORDER BY sort_order, id').all().map((row) => {
      const pages = Array(row.page_count).fill(null);
      const pageMarkdown = Array(row.page_count).fill(null);
      db.prepare('SELECT page_index, image_url, markdown FROM book_pages WHERE book_id = ? ORDER BY page_index')
        .all(row.id).forEach((page) => { pages[page.page_index] = page.image_url; pageMarkdown[page.page_index] = page.markdown; });
      return {
        id: row.id, name: row.name, size: row.size, cover: row.cover, preset: row.preset,
        pageCount: row.page_count, pages, pageMarkdown, coverImage: row.cover_image,
        ribbonColor: row.ribbon_color, ribbonLength: row.ribbon_length,
        pageLayout: row.page_layout ?? layoutFromPreset(row.preset),
        palette: { ...paletteFromPreset(row.preset), ...(row.palette_json ? JSON.parse(row.palette_json) : {}) },
        coverWindows: row.cover_windows_json ? JSON.parse(row.cover_windows_json) : {},
        coverMaterial: row.cover_material ?? 'smooth',
        coverText: row.cover_text_json ? JSON.parse(row.cover_text_json) : {},
        ...(row.legacy_pages ? { legacyPages: true } : {}),
      };
    });
  }
  function listSkyPresets() {
    return db.prepare('SELECT * FROM sky_presets ORDER BY sort_order, id').all().map((row) => ({
      id: row.id, name: row.name, colorCode: row.color_code, createdAt: row.created_at,
      version: row.version, environment: JSON.parse(row.environment_json), clouds: JSON.parse(row.clouds_json),
      ...(row.base_asset_id ? { baseEnvironment: { assetId: row.base_asset_id, version: row.base_version } } : {}),
    }));
  }
  let snapshotQueue = Promise.resolve();
  function exportSnapshots() {
    snapshotQueue = snapshotQueue.catch(() => {}).then(async () => {
      await writeSnapshot(resolve(root, 'public/books.json'), { version: 1, books: listBooks() });
      await writeSnapshot(resolve(root, 'public/sky-presets.json'), { presets: listSkyPresets() });
    });
    return snapshotQueue;
  }

  if (!db.prepare("SELECT value FROM metadata WHERE key = 'json_imported'").get()) {
    const catalog = await readJson(resolve(root, 'public/books.json'), { books: [] });
    const legacy = await readJson(resolve(root, 'public/book-pages.json'), { pages: {} });
    const skies = await readJson(resolve(root, 'public/sky-presets.json'), { presets: [] });
    transaction(() => {
      const sourceBooks = catalog.books?.length ? catalog.books : [{
        id: 'original-journal', name: '原版手帐', size: 'standard', cover: 'perforated',
        preset: 'journal', pageCount: JOURNAL_PAGES.length, pages: [], legacyPages: true,
      }];
      sourceBooks.forEach((book, index) => {
        const pages = Array.from({ length: book.pageCount }, (_, page) => book.pages?.[page] ?? null);
        if (book.legacyPages && (!book.pages || book.pages.length === 0)) {
          JOURNAL_PAGES.forEach((filename, page) => { if (page < pages.length) pages[page] = defaultPageUrl(filename); });
          Object.entries(legacy.pages ?? {}).forEach(([page, url]) => {
            if (Number(page) < pages.length) pages[Number(page)] = url;
          });
        }
        insertBook({ ...book, pages }, index);
      });
      (skies.presets ?? []).forEach((preset, index) => writeSky.run(
        preset.id, preset.name, preset.colorCode, preset.createdAt ?? null, preset.version ?? 1,
        JSON.stringify(preset.environment ?? {}), JSON.stringify(preset.clouds ?? {}), index,
      ));
      db.prepare("INSERT INTO metadata (key, value) VALUES ('json_imported', '1')").run();
    });
    await exportSnapshots();
  }

  // Keep the existing book and sky tables as editable drafts. This migration only
  // adds discoverability and an immutable first version for legacy sky presets.
  if (!db.prepare("SELECT value FROM metadata WHERE key = 'asset_catalog_v1'").get()) {
    const insertAsset = db.prepare(`INSERT OR IGNORE INTO assets
      (id, type, subtype, name, status, origin, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'active', 'legacy', ?, ?)`);
    const insertVersion = db.prepare(`INSERT OR IGNORE INTO asset_versions
      (asset_id, version, schema_version, payload_json, content_sha256, created_at)
      VALUES (?, 1, 1, ?, ?, ?)`);
    const now = new Date().toISOString();
    transaction(() => {
      for (const book of listBooks()) insertAsset.run(book.id, 'book', '', book.name, now, now);
      for (const preset of listSkyPresets()) {
        const created = preset.createdAt || now;
        insertAsset.run(preset.id, 'environment', 'sky', preset.name, created, now);
        const payload = JSON.stringify(preset);
        insertVersion.run(preset.id, payload, createHash('sha256').update(payload).digest('hex'), created);
      }
      db.prepare("INSERT INTO metadata (key, value) VALUES ('asset_catalog_v1', '1')").run();
    });
  }

  function listAssets({ type, status = 'active' } = {}) {
    const rows = db.prepare(`SELECT a.*, (SELECT MAX(v.version) FROM asset_versions v WHERE v.asset_id = a.id) AS latest_version
      FROM assets a WHERE (? IS NULL OR a.type = ?) AND (? IS NULL OR a.status = ?)
      ORDER BY a.type, a.name, a.id`).all(type ?? null, type ?? null, status, status);
    return rows.map((row) => ({
      id: row.id, type: row.type, subtype: row.subtype, name: row.name, status: row.status,
      origin: row.origin, createdAt: row.created_at, updatedAt: row.updated_at,
      latestVersion: row.latest_version,
    }));
  }
  function getAsset(id) {
    const asset = listAssets({ status: null }).find((item) => item.id === id);
    if (!asset) return null;
    const files = db.prepare('SELECT id, role, path, mime_type, byte_size, sha256 FROM asset_files WHERE asset_id = ? ORDER BY path').all(id);
    return { ...asset, files: files.map((file) => ({ id: file.id, role: file.role, path: file.path,
      mimeType: file.mime_type, byteSize: file.byte_size, sha256: file.sha256 })) };
  }

  function listAssetVersions(id) {
    return db.prepare(`SELECT version, schema_version, content_sha256, created_at
      FROM asset_versions WHERE asset_id = ? ORDER BY version DESC`).all(id)
      .map((row) => ({ version: row.version, schemaVersion: row.schema_version,
        contentSha256: row.content_sha256, createdAt: row.created_at }));
  }
  function getAssetVersion(id, version) {
    const row = db.prepare(`SELECT version, schema_version, payload_json, content_sha256, created_at
      FROM asset_versions WHERE asset_id = ? AND version = ?`).get(id, version);
    return row ? { version: row.version, schemaVersion: row.schema_version,
      payload: JSON.parse(row.payload_json), contentSha256: row.content_sha256, createdAt: row.created_at } : null;
  }

  async function syncBookBaseAppearance() {
    const sourceFiles = [
      'bookBaseAppearance.js', 'bookConfig.js', 'bookAppearance.js', 'createBook.js',
      'bookMotion.js', 'bookFloat.js', 'bookPageTurn.js', 'coverMaterials.js',
      'coverLayouts.js', 'bookStyles.js',
    ];
    const sourceHashes = {};
    for (const filename of sourceFiles) {
      const code = await readFile(resolve(import.meta.dirname, '../src/objects/book', filename));
      sourceHashes[filename] = createHash('sha256').update(code).digest('hex');
    }
    const texturePath = resolve(root, 'public', BOOK_BASE_APPEARANCE.files.wovenNormal.slice(1));
    const texture = await readFile(texturePath).catch(() => null);
    const payload = {
      type: 'book-base-appearance',
      definition: BOOK_BASE_APPEARANCE,
      implementation: { sourceHashes },
      fileHashes: { wovenNormal: texture ? createHash('sha256').update(texture).digest('hex') : null },
    };
    const serialized = JSON.stringify(payload);
    const sha256 = createHash('sha256').update(serialized).digest('hex');
    const now = new Date().toISOString();
    transaction(() => {
      db.prepare(`INSERT INTO assets (id, type, subtype, name, status, origin, created_at, updated_at)
        VALUES (?, 'model', 'procedural-book-base', ?, 'active', 'native', ?, ?)
        ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`)
        .run(BOOK_BASE_APPEARANCE.id, BOOK_BASE_APPEARANCE.name, now, now);
      const latest = db.prepare(`SELECT version, content_sha256 FROM asset_versions
        WHERE asset_id = ? ORDER BY version DESC LIMIT 1`).get(BOOK_BASE_APPEARANCE.id);
      if (latest?.content_sha256 !== sha256) {
        db.prepare(`INSERT INTO asset_versions
          (asset_id, version, schema_version, payload_json, content_sha256, created_at)
          VALUES (?, ?, 1, ?, ?, ?)`).run(BOOK_BASE_APPEARANCE.id, (latest?.version ?? 0) + 1, serialized, sha256, now);
      }
    });
  }

  async function syncFoldoutAssets() {
    const now = new Date().toISOString();
    const rendererCode = await readFile(resolve(import.meta.dirname, '../src/objects/foldout/createFoldout.js'));
    const definitions = [
      {
        data: FOLDOUT_BASE_APPEARANCE, type: 'model', subtype: 'procedural-foldout-base',
        payload: { type: 'foldout-base-appearance', definition: FOLDOUT_BASE_APPEARANCE,
          implementation: { rendererSha256: createHash('sha256').update(rendererCode).digest('hex') } },
      },
      { data: FOLDOUT_CONTENT, type: 'foldout', subtype: 'panel-content',
        payload: { type: 'foldout-content', content: FOLDOUT_CONTENT } },
    ];
    for (const entry of definitions) {
      const serialized = JSON.stringify(entry.payload);
      const sha256 = createHash('sha256').update(serialized).digest('hex');
      transaction(() => {
        db.prepare(`INSERT INTO assets (id, type, subtype, name, status, origin, created_at, updated_at)
          VALUES (?, ?, ?, ?, 'active', 'native', ?, ?)
          ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`)
          .run(entry.data.id, entry.type, entry.subtype, entry.data.name, now, now);
        const latest = db.prepare(`SELECT version, content_sha256 FROM asset_versions
          WHERE asset_id = ? ORDER BY version DESC LIMIT 1`).get(entry.data.id);
        if (latest?.content_sha256 !== sha256 && !(entry.type === 'foldout' && latest)) db.prepare(`INSERT INTO asset_versions
          (asset_id, version, schema_version, payload_json, content_sha256, created_at)
          VALUES (?, ?, 1, ?, ?, ?)`).run(entry.data.id, (latest?.version ?? 0) + 1, serialized, sha256, now);
      });
    }
  }
  function listFoldouts() {
    return db.prepare('SELECT id, name, panels_json, updated_at FROM foldout_drafts ORDER BY name, id').all()
      .map((row) => ({ id: row.id, name: row.name, panels: JSON.parse(row.panels_json), updatedAt: row.updated_at }));
  }
  function saveFoldout(input) {
    if (!input || typeof input !== 'object') throw new Error('折页内容无效');
    const id = input.id || `foldout-${randomUUID()}`;
    const name = String(input.name ?? '').trim().slice(0, 80);
    if (!name) throw new Error('请填写折页名称');
    if (!Array.isArray(input.panels) || input.panels.length !== FOLDOUT_BASE_APPEARANCE.panel.count) throw new Error('折页段数无效');
    const panels = input.panels.map((panel) => {
      if (!panel || typeof panel.title !== 'string' || typeof panel.body !== 'string' ||
        panel.title.length > 120 || panel.body.length > 1000) throw new Error('折页文字无效');
      return { title: panel.title, body: panel.body };
    });
    const existing = db.prepare('SELECT type FROM assets WHERE id = ?').get(id);
    if (existing && existing.type !== 'foldout') throw new Error('资产 ID 已被其他类型使用');
    const now = new Date().toISOString();
    transaction(() => {
      db.prepare(`INSERT INTO assets (id, type, subtype, name, status, origin, created_at, updated_at)
        VALUES (?, 'foldout', 'panel-content', ?, 'active', 'native', ?, ?)
        ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`)
        .run(id, name, now, now);
      db.prepare(`INSERT INTO foldout_drafts (id, name, panels_json, updated_at)
        VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name,
        panels_json = excluded.panels_json, updated_at = excluded.updated_at`)
        .run(id, name, JSON.stringify(panels), now);
    });
    return { id, name, panels, updatedAt: now };
  }
  function publishFoldout(id) {
    const foldout = listFoldouts().find((item) => item.id === id);
    if (!foldout) throw new Error('找不到指定折页');
    const baseVersion = listAssetVersions(FOLDOUT_BASE_APPEARANCE.id)[0]?.version;
    if (!baseVersion) throw new Error('折页基础外观尚未登记');
    const payload = { type: 'foldout-content', content: foldout,
      baseAppearance: { assetId: FOLDOUT_BASE_APPEARANCE.id, version: baseVersion } };
    const serialized = JSON.stringify(payload);
    const latest = listAssetVersions(id)[0];
    const version = (latest?.version ?? 0) + 1;
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO asset_versions (asset_id, version, schema_version, payload_json, content_sha256, created_at)
      VALUES (?, ?, 1, ?, ?, ?)`).run(id, version, serialized,
      createHash('sha256').update(serialized).digest('hex'), now);
    return getAssetVersion(id, version);
  }
  function listScenes() {
    return db.prepare(`SELECT s.id, a.name, s.scene_type, s.updated_at
      FROM scene_drafts s JOIN assets a ON a.id = s.id ORDER BY a.name, s.id`).all()
      .map((row) => ({ id: row.id, name: row.name, sceneType: row.scene_type, updatedAt: row.updated_at }));
  }
  function getScene(id) {
    const row = db.prepare(`SELECT s.id, a.name, s.scene_type, s.config_json, s.updated_at
      FROM scene_drafts s JOIN assets a ON a.id = s.id WHERE s.id = ?`).get(id);
    if (!row) return null;
    const refs = db.prepare(`SELECT slot, asset_id, asset_version FROM scene_asset_refs
      WHERE scene_id = ? ORDER BY slot`).all(id).map((ref) => ({
      slot: ref.slot, assetId: ref.asset_id, version: ref.asset_version,
    }));
    return { id: row.id, name: row.name, sceneType: row.scene_type,
      config: JSON.parse(row.config_json), refs, updatedAt: row.updated_at };
  }
  function resolveSceneRefs(refs) {
    const assetsBySlot = {};
    for (const ref of refs) {
      const asset = getAsset(ref.assetId);
      if (!asset) throw new Error(`场景引用的资产不存在：${ref.assetId}`);
      let data;
      if (ref.version != null) data = getAssetVersion(ref.assetId, ref.version)?.payload ?? null;
      else if (asset.type === 'book') data = listBooks().find((book) => book.id === ref.assetId) ?? null;
      else if (asset.type === 'foldout') data = listFoldouts().find((foldout) => foldout.id === ref.assetId) ?? null;
      else if (asset.type === 'environment' && asset.subtype === 'sky') data = listSkyPresets().find((preset) => preset.id === ref.assetId) ?? null;
      else data = getAssetVersion(ref.assetId, asset.latestVersion)?.payload ?? null;
      if (!data) throw new Error(`场景引用的资产数据不存在：${ref.assetId}`);
      assetsBySlot[ref.slot] = { asset, version: ref.version, data };
    }
    return assetsBySlot;
  }
  function getSceneBundle(id) {
    const scene = getScene(id);
    if (!scene) return null;
    const assetsBySlot = resolveSceneRefs(scene.refs);
    return { scene, assetsBySlot };
  }
  function getSceneVersionBundle(id, version) {
    const snapshot = getAssetVersion(id, version);
    if (!snapshot || snapshot.payload.type !== 'scene') return null;
    const scene = snapshot.payload.scene;
    return { scene, sceneVersion: snapshot.version, assetsBySlot: resolveSceneRefs(scene.refs) };
  }
  function publishScene(id) {
    const draft = getScene(id);
    if (!draft) throw new Error('找不到指定场景');
    const refs = draft.refs.map((ref) => {
      const asset = getAsset(ref.assetId);
      if (!asset) throw new Error(`场景引用的资产不存在：${ref.assetId}`);
      const version = ref.version ?? asset.latestVersion;
      if (!version) throw new Error(`请先发布资产「${asset.name}」再发布场景`);
      const published = getAssetVersion(ref.assetId, version);
      if (!published) throw new Error(`资产「${asset.name}」的版本 v${version} 不存在`);
      if (ref.version == null && asset.type === 'book') {
        const current = listBooks().find((book) => book.id === ref.assetId);
        const frozen = structuredClone(published.payload.book);
        if (!current || !frozen) throw new Error(`请先发布书本「${asset.name}」`);
        for (const file of published.payload.files ?? []) {
          frozen.pages = frozen.pages.map((url) => url === file.url ? file.source : url);
          if (frozen.coverImage === file.url) frozen.coverImage = file.source;
        }
        if (!isDeepStrictEqual(current, frozen)) throw new Error(`书本「${asset.name}」有未发布的修改，请先发布书本`);
      }
      if (ref.version == null && asset.type === 'foldout') {
        const current = listFoldouts().find((foldout) => foldout.id === ref.assetId);
        const frozen = published.payload.content;
        if (!current || !frozen || !isDeepStrictEqual(
          { name: current.name, panels: current.panels },
          { name: frozen.name, panels: frozen.panels },
        )) throw new Error(`折页「${asset.name}」有未发布的修改，请先发布折页`);
      }
      return { ...ref, version };
    });
    for (const [contentSlot, baseSlot] of [['book-content', 'book-base'], ['foldout-content', 'foldout-base']]) {
      const contentRef = refs.find((ref) => ref.slot === contentSlot);
      const baseRef = refs.find((ref) => ref.slot === baseSlot);
      if (!contentRef || !baseRef) continue;
      const required = getAssetVersion(contentRef.assetId, contentRef.version)?.payload.baseAppearance;
      if (!required) continue;
      if (baseRef.assetId !== required.assetId) throw new Error(`${contentSlot} 的基础外观引用不一致`);
      const draftBase = draft.refs.find((ref) => ref.slot === baseSlot);
      if (draftBase.version != null && draftBase.version !== required.version) throw new Error(`${baseSlot} 的版本与内容资产不一致`);
      baseRef.version = required.version;
    }
    const scene = { ...draft, refs };
    const payload = { type: 'scene', scene };
    const serialized = JSON.stringify(payload);
    const latest = listAssetVersions(id)[0];
    const version = (latest?.version ?? 0) + 1;
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO asset_versions (asset_id, version, schema_version, payload_json, content_sha256, created_at)
      VALUES (?, ?, 1, ?, ?, ?)`).run(id, version, serialized,
      createHash('sha256').update(serialized).digest('hex'), now);
    return getAssetVersion(id, version);
  }
  function saveScene(input) {
    if (!input || typeof input !== 'object') throw new Error('场景方案无效');
    const id = input.id || `scene-${randomUUID()}`;
    const name = String(input.name ?? '').trim().slice(0, 80);
    const sceneType = String(input.sceneType ?? '').trim();
    if (!name || !/^[a-z][a-z0-9-]{0,39}$/.test(sceneType)) throw new Error('场景名称或类型无效');
    const config = input.config;
    const vector = (value) => Array.isArray(value) && value.length === 3 && value.every((item) => typeof item === 'number' && Number.isFinite(item));
    if (!config || typeof config !== 'object' || !config.environment || !config.clouds ||
      !config.camera?.views || !['foldout', 'book'].includes(config.initialSubject) ||
      !['foldout', 'book'].every((kind) => vector(config.camera.views[kind]?.position) && vector(config.camera.views[kind]?.target))) throw new Error('场景参数不完整');
    const numericFieldsValid = (values, defaults) => Object.entries(defaults).every(([key, fallback]) =>
      typeof fallback === 'string' ? typeof values[key] === 'string' && /^#[0-9a-fA-F]{6}$/.test(values[key])
        : typeof values[key] === 'number' && Number.isFinite(values[key]));
    if (!numericFieldsValid(config.environment, ENVIRONMENT_BASE.defaults.environment) ||
      !numericFieldsValid(config.clouds, ENVIRONMENT_BASE.defaults.clouds)) throw new Error('环境参数无效');
    if (!Array.isArray(input.refs) || input.refs.some((ref) => !ref || typeof ref.slot !== 'string' ||
      !/^[a-z][a-z0-9-]{0,39}$/.test(ref.slot) || typeof ref.assetId !== 'string' ||
      (ref.version != null && (!Number.isInteger(ref.version) || ref.version < 1)))) throw new Error('场景资产引用无效');
    if (new Set(input.refs.map((ref) => ref.slot)).size !== input.refs.length) throw new Error('场景资产位置重复');
    const existing = db.prepare('SELECT type FROM assets WHERE id = ?').get(id);
    if (existing && existing.type !== 'scene') throw new Error('资产 ID 已被其他类型使用');
    const now = new Date().toISOString();
    transaction(() => {
      db.prepare(`INSERT INTO assets (id, type, subtype, name, status, origin, created_at, updated_at)
        VALUES (?, 'scene', ?, ?, 'active', 'native', ?, ?)
        ON CONFLICT(id) DO UPDATE SET name = excluded.name, subtype = excluded.subtype, updated_at = excluded.updated_at`)
        .run(id, sceneType, name, now, now);
      db.prepare(`INSERT INTO scene_drafts (id, scene_type, config_json, updated_at)
        VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET scene_type = excluded.scene_type,
        config_json = excluded.config_json, updated_at = excluded.updated_at`)
        .run(id, sceneType, JSON.stringify(config), now);
      db.prepare('DELETE FROM scene_asset_refs WHERE scene_id = ?').run(id);
      const insertRef = db.prepare(`INSERT INTO scene_asset_refs (scene_id, slot, asset_id, asset_version)
        VALUES (?, ?, ?, ?)`);
      for (const ref of input.refs) insertRef.run(id, ref.slot, ref.assetId, ref.version ?? null);
    });
    return getScene(id);
  }

  async function syncEnvironmentBase() {
    const sourceFiles = ['environment/environmentBase.js', 'environment/createEnvironment.js', 'objects/createCloudLayer.js'];
    const sourceHashes = {};
    for (const file of sourceFiles) {
      const code = await readFile(resolve(import.meta.dirname, '../src', file));
      sourceHashes[file] = createHash('sha256').update(code).digest('hex');
    }
    const payload = { type: 'environment-base', definition: ENVIRONMENT_BASE, implementation: { sourceHashes } };
    const serialized = JSON.stringify(payload);
    const sha256 = createHash('sha256').update(serialized).digest('hex');
    const now = new Date().toISOString();
    transaction(() => {
      db.prepare(`INSERT INTO assets (id, type, subtype, name, status, origin, created_at, updated_at)
        VALUES (?, 'environment', 'procedural-sky-base', ?, 'active', 'native', ?, ?)
        ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`)
        .run(ENVIRONMENT_BASE.id, ENVIRONMENT_BASE.name, now, now);
      const latest = db.prepare(`SELECT version, content_sha256 FROM asset_versions
        WHERE asset_id = ? ORDER BY version DESC LIMIT 1`).get(ENVIRONMENT_BASE.id);
      if (latest?.content_sha256 !== sha256) db.prepare(`INSERT INTO asset_versions
        (asset_id, version, schema_version, payload_json, content_sha256, created_at)
        VALUES (?, ?, 1, ?, ?, ?)`).run(ENVIRONMENT_BASE.id, (latest?.version ?? 0) + 1, serialized, sha256, now);
    });
    const version = listAssetVersions(ENVIRONMENT_BASE.id)[0].version;
    db.prepare(`UPDATE sky_presets SET base_asset_id = ?, base_version = ?
      WHERE base_asset_id IS NULL`).run(ENVIRONMENT_BASE.id, version);
  }

  async function publishBookInternal(id) {
    if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('书本 ID 不适合发布为文件路径');
    const book = listBooks().find((item) => item.id === id);
    if (!book) throw new Error('找不到指定的书');
    const nextVersion = (db.prepare('SELECT MAX(version) AS latest FROM asset_versions WHERE asset_id = ?').get(id).latest ?? 0) + 1;
    const publicationId = randomUUID();
    const folder = resolve(root, 'public/assets/versions/books', id, publicationId);
    const published = { ...book, pages: [...book.pages], pageMarkdown: [...book.pageMarkdown] };
    const files = [];
    const copied = new Map();
    async function freeze(url, role) {
      if (copied.has(url)) return copied.get(url);
      let pathname;
      try { pathname = decodeURIComponent(url); } catch { throw new Error(`素材路径无效：${url}`); }
      if (!pathname.startsWith('/assets/') || pathname.split(/[\\/]/).includes('..')) throw new Error(`素材路径无效：${url}`);
      const publicRoot = resolve(root, 'public');
      const source = resolve(publicRoot, pathname.slice(1));
      if (!source.startsWith(`${publicRoot}${sep}`)) throw new Error(`素材路径无效：${url}`);
      const bytes = await readFile(source).catch(() => { throw new Error(`素材文件缺失：${url}`); });
      const extension = extname(source).toLowerCase();
      if (!['.png', '.jpg', '.jpeg', '.webp'].includes(extension)) throw new Error(`不支持的素材格式：${url}`);
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      await mkdir(folder, { recursive: true });
      const filename = `${String(files.length + 1).padStart(3, '0')}-${sha256.slice(0, 16)}${extension}`;
      await writeFile(resolve(folder, filename), bytes, { flag: 'wx' });
      const versionUrl = `/assets/versions/books/${id}/${publicationId}/${filename}`;
      files.push({ role, source: url, url: versionUrl, byteSize: bytes.length, sha256 });
      copied.set(url, versionUrl);
      return versionUrl;
    }
    for (const [index, url] of book.pages.entries()) if (url) published.pages[index] = await freeze(url, 'page');
    if (book.coverImage) published.coverImage = await freeze(book.coverImage, 'cover');
    const baseVersion = listAssetVersions(BOOK_BASE_APPEARANCE.id)[0]?.version;
    if (!baseVersion) throw new Error('书本基础外观尚未登记');
    const payload = { type: 'book', book: published,
      baseAppearance: { assetId: BOOK_BASE_APPEARANCE.id, version: baseVersion }, files };
    const serialized = JSON.stringify(payload);
    const sha256 = createHash('sha256').update(serialized).digest('hex');
    const now = new Date().toISOString();
    transaction(() => {
      db.prepare(`INSERT INTO asset_versions
        (asset_id, version, schema_version, payload_json, content_sha256, created_at)
        VALUES (?, ?, 1, ?, ?, ?)`).run(id, nextVersion, serialized, sha256, now);
      const insertAsset = db.prepare(`INSERT INTO assets
        (id, type, subtype, name, status, origin, created_at, updated_at)
        VALUES (?, 'media', ?, ?, 'active', 'native', ?, ?)`);
      const insertFile = db.prepare(`INSERT INTO asset_files
        (id, asset_id, role, path, mime_type, byte_size, sha256, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
      for (const file of files) {
        const fileId = `file-${randomUUID()}`;
        insertAsset.run(fileId, `published-${file.role}`, file.url.split('/').at(-1), now, now);
        const extension = extname(file.url).toLowerCase();
        insertFile.run(`file-record-${randomUUID()}`, fileId, file.role, file.url,
          extension === '.png' ? 'image/png' : extension === '.webp' ? 'image/webp' : 'image/jpeg',
          file.byteSize, file.sha256, now);
      }
    });
    return getAssetVersion(id, nextVersion);
  }
  let publishQueue = Promise.resolve();
  function publishBook(id) {
    const next = publishQueue.then(() => publishBookInternal(id));
    publishQueue = next.catch(() => {});
    return next;
  }

  async function registerReferencedFiles() {
    const candidates = new Map();
    for (const book of listBooks()) {
      for (const url of book.pages) if (url) candidates.set(url, 'book-page');
      if (book.coverImage) candidates.set(book.coverImage, 'book-cover');
    }
    for (const path of [
      '/assets/books/hybrid-book-shell.glb',
      '/assets/books/book-shell-blockout.glb',
      '/assets/books/book-shell-embroidered.glb',
      '/assets/books/book-shell-textured-morandi.glb',
      '/assets/books/book-shell-woven-morandi.glb',
      '/assets/books/woven-cloth-normal.png',
    ]) candidates.set(path, path.endsWith('.glb') ? 'book-model' : 'book-texture');
    const existing = db.prepare('SELECT id, sha256 FROM asset_files WHERE path = ?');
    const insertAsset = db.prepare(`INSERT OR IGNORE INTO assets
      (id, type, subtype, name, status, origin, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'active', 'imported', ?, ?)`);
    const insertFile = db.prepare(`INSERT OR IGNORE INTO asset_files
      (id, asset_id, role, path, mime_type, byte_size, sha256, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };
    const missing = [];
    let added = 0;
    for (const [url, role] of candidates) {
      let pathname;
      try { pathname = decodeURIComponent(url); } catch { missing.push(url); continue; }
      if (!pathname.startsWith('/assets/') || pathname.split(/[\\/]/).includes('..')) { missing.push(url); continue; }
      const file = resolve(root, 'public', pathname.slice(1));
      const publicRoot = resolve(root, 'public');
      if (!file.startsWith(`${publicRoot}${sep}`)) { missing.push(url); continue; }
      const info = await stat(file).catch(() => null);
      if (!info?.isFile()) { missing.push(url); continue; }
      const kind = mime[extname(file).toLowerCase()];
      if (!kind) continue;
      const sha256 = createHash('sha256').update(await readFile(file)).digest('hex');
      const previous = existing.get(url);
      if (previous) {
        if (previous.sha256 !== sha256) console.warn(`[assets] 已登记文件内容发生变化：${url}`);
        continue;
      }
      const assetId = `file-${createHash('sha256').update(url).digest('hex').slice(0, 24)}`;
      const now = new Date().toISOString();
      transaction(() => {
        insertAsset.run(assetId, kind === 'model/gltf-binary' ? 'model' : 'media', role, file.split(/[\\/]/).at(-1), now, now);
        insertFile.run(`file-record-${randomUUID()}`, assetId, role, url, kind, info.size, sha256, now);
      });
      added++;
    }
    return { added, missing };
  }

  async function saveBook(input) {
    const existing = input.id ? db.prepare('SELECT sort_order, legacy_pages FROM books WHERE id = ?').get(input.id) : null;
    if (input.id && !existing) throw new Error('找不到指定的书');
    const book = {
      id: existing ? input.id : `book-${randomUUID()}`,
      name: input.name, size: input.size, cover: input.cover, preset: input.preset,
      pageCount: input.pageCount, pages: Array.from({ length: input.pageCount }, (_, index) => input.pages[index] ?? null),
      pageMarkdown: Array.from({ length: input.pageCount }, (_, index) => input.pageMarkdown?.[index] ?? null),
      coverImage: input.coverImage ?? null, ribbonColor: input.ribbonColor ?? null,
      ribbonLength: input.ribbonLength ?? 1.22 / 3.72,
      pageLayout: input.pageLayout ?? layoutFromPreset(input.preset),
      palette: { ...paletteFromPreset(input.preset), ...input.palette },
      coverWindows: input.coverWindows ?? {},
      coverMaterial: input.coverMaterial ?? 'smooth',
      coverText: input.coverText ?? {},
      legacyPages: Boolean(existing?.legacy_pages),
    };
    const order = existing?.sort_order ?? db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM books').get().next;
    transaction(() => {
      insertBook(book, order);
      const now = new Date().toISOString();
      db.prepare(`INSERT INTO assets (id, type, subtype, name, status, origin, created_at, updated_at)
        VALUES (?, 'book', '', ?, 'active', 'native', ?, ?)
        ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`)
        .run(book.id, book.name, now, now);
    });
    await registerReferencedFiles();
    await exportSnapshots();
    return book;
  }
  async function setPage(bookId, pageIndex, imageUrl) {
    const book = db.prepare('SELECT page_count FROM books WHERE id = ?').get(bookId);
    if (!book || !Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= book.page_count) throw new Error('无效的书本或页码');
    db.prepare('UPDATE book_pages SET image_url = ?, markdown = NULL WHERE book_id = ? AND page_index = ?').run(imageUrl, bookId, pageIndex);
    await registerReferencedFiles();
    await exportSnapshots();
  }
  async function setCover(bookId, imageUrl) {
    const result = db.prepare('UPDATE books SET cover_image = ? WHERE id = ?').run(imageUrl, bookId);
    if (!result.changes) throw new Error('找不到指定的书');
    await registerReferencedFiles();
    await exportSnapshots();
  }
  async function saveSkyPreset(preset) {
    const colors = `${preset.environment?.skyTop ?? '000000'}-${preset.environment?.skyHorizon ?? '000000'}`
      .replace(/#/g, '').toUpperCase();
    const siblings = db.prepare('SELECT COUNT(*) AS count FROM sky_presets WHERE color_code = ?').get(colors).count;
    const id = `${colors}-${String(siblings + 1).padStart(2, '0')}`;
    const order = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM sky_presets').get().next;
    const saved = { ...preset, id, name: id, colorCode: colors };
    const baseVersion = listAssetVersions(ENVIRONMENT_BASE.id)[0]?.version;
    if (!baseVersion) throw new Error('环境基础定义尚未登记');
    saved.baseEnvironment = { assetId: ENVIRONMENT_BASE.id, version: baseVersion };
    transaction(() => {
      writeSky.run(id, id, colors, saved.createdAt ?? null, saved.version ?? 1,
        JSON.stringify(saved.environment ?? {}), JSON.stringify(saved.clouds ?? {}), order);
      db.prepare('UPDATE sky_presets SET base_asset_id = ?, base_version = ? WHERE id = ?')
        .run(ENVIRONMENT_BASE.id, baseVersion, id);
      const now = new Date().toISOString();
      db.prepare(`INSERT INTO assets (id, type, subtype, name, status, origin, created_at, updated_at)
        VALUES (?, 'environment', 'sky', ?, 'active', 'native', ?, ?)`).run(id, id, saved.createdAt ?? now, now);
      const payload = JSON.stringify(saved);
      db.prepare(`INSERT INTO asset_versions (asset_id, version, schema_version, payload_json, content_sha256, created_at)
        VALUES (?, 1, 1, ?, ?, ?)`).run(id, payload, createHash('sha256').update(payload).digest('hex'), now);
    });
    await exportSnapshots();
    return saved;
  }
  const fileInventory = await registerReferencedFiles();
  if (fileInventory.missing.length) console.warn(`[assets] ${fileInventory.missing.length} 个引用文件缺失：`, fileInventory.missing);
  await syncBookBaseAppearance();
  await syncFoldoutAssets();
  db.prepare(`INSERT OR IGNORE INTO foldout_drafts (id, name, panels_json, updated_at)
    VALUES (?, ?, ?, ?)`).run(FOLDOUT_CONTENT.id, FOLDOUT_CONTENT.name,
    JSON.stringify(prepareAboutMe(FOLDOUT_CONTENT).panels), new Date().toISOString());
  await syncEnvironmentBase();
  if (!getScene(DEFAULT_SCENE.id)) {
    const firstBook = listBooks()[0];
    saveScene({ ...DEFAULT_SCENE, refs: [
      ...DEFAULT_SCENE.refs,
      ...(firstBook ? [{ slot: 'book-content', assetId: firstBook.id }] : []),
    ] });
  }
  return { db, listBooks, listSkyPresets, listFoldouts, saveFoldout, publishFoldout,
    listScenes, getScene, getSceneBundle, getSceneVersionBundle, saveScene, publishScene,
    listAssets, getAsset, listAssetVersions, getAssetVersion, publishBook,
    saveBook, setPage, setCover, saveSkyPreset, exportSnapshots,
    close() { db.close(); } };
}
