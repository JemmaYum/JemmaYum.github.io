import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'public/about/foldout');
process.env.ABOUT_RENDER_CHILD = '1';
const server = await createServer({ root, configFile: resolve(root, 'vite.config.js'), server: { host: '127.0.0.1', port: 5187, strictPort: true } });
let browser;
try {
  await server.listen();
  const browserPath = process.env.CHROME_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined);
  browser = await chromium.launch({ headless: true, ...(browserPath ? { executablePath: browserPath } : {}) });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await page.goto('http://127.0.0.1:5187/about/foldout.html', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('.paper').length > 0 && document.fonts.status === 'loaded');
  const overflow = await page.locator('.paper[data-overflow="true"]').count();
  if (overflow) throw new Error(`${overflow} foldout pages overflow; fix the HTML layout before exporting`);
  const pages = page.locator('.paper');
  const count = await pages.count();
  if (!count) throw new Error('No foldout pages were rendered');
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  const manifest = { version: 1, pageCount: count, pages: [] };
  for (let index = 0; index < count; index++) {
    const filename = `page-${String(index + 1).padStart(3, '0')}.png`;
    await pages.nth(index).screenshot({ path: resolve(output, filename), animations: 'disabled' });
    manifest.pages.push(`/about/foldout/${filename}`);
  }
  await writeFile(resolve(output, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`Exported ${count} foldout textures to ${output}`);
} finally {
  await browser?.close();
  await server.close();
}



