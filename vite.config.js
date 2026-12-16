import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// 2ページ構成：index.html（3Dの世界） / station.html（メンバー紹介）
// base: './' にしておくと、GitHub Pages などのサブディレクトリでもそのまま動く
export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        station: resolve(import.meta.dirname, 'station.html'),
      },
    },
  },
});
