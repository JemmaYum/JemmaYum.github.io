import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';

function aboutTextureWatcher() {
  return {
    name: 'about-texture-watcher',
    configureServer(server) {
      if (process.env.ABOUT_RENDER_CHILD) return;
      let timer;
      let rendering = false;
      let pending = false;
      const render = () => {
        if (rendering) { pending = true; return; }
        rendering = true;
        const child = spawn(process.execPath, ['scripts/render-about-foldout.js'], {
          cwd: process.cwd(), stdio: 'inherit', env: { ...process.env, ABOUT_RENDER_CHILD: '1' },
        });
        child.on('exit', (code) => {
          rendering = false;
          if (code !== 0) console.error('[about] 折页纹理生成失败');
          if (pending) { pending = false; render(); }
        });
      };
      server.watcher.on('change', (path) => {
        if (!/[\\/]src[\\/]objects[\\/]foldout[\\/]aboutMeContent\.js$|[\\/]about[\\/]foldout\.(js|css)$/.test(path)) return;
        clearTimeout(timer);
        timer = setTimeout(render, 400);
      });
    },
  };
}

export default defineConfig({
  plugins: [aboutTextureWatcher()],
  server: { proxy: { '/api': 'http://127.0.0.1:4174' } },
  build: { rollupOptions: { input: {
    main: resolve('index.html'),
    about: resolve('about/index.html'),
    foldout: resolve('about/foldout.html'),
  } } },
});
