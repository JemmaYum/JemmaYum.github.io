import { openStore } from '../server/storage.js';

const store = await openStore();
await store.exportSnapshots();
console.log(`SQLite ready: ${store.listBooks().length} books, ${store.listSkyPresets().length} sky presets`);
store.close();
