import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Compile the local patch, not the demo's historical vendor tarball.
export default defineConfig({
  plugins: [vue()],
  build: {
    outDir: '.article-layout-tests',
    lib: { entry: 'tests/article-layout-entry.ts', formats: ['es'], fileName: 'entry' },
    rollupOptions: { external: /^(?:vue(?:\/|$)|@vue\/|vue-router$|lucide-vue-next$)/ },
  },
});
