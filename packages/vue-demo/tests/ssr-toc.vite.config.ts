import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
export default defineConfig({ plugins: [vue()], resolve: { dedupe: ['vue'] }, ssr: { noExternal: ['reka-ui'] }, build: { outDir: '.ssr-toc-tests' } });
