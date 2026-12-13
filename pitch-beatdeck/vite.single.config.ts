import { defineConfig, mergeConfig, type UserConfig } from 'vite';
import base from './vite.config';

/**
 * One-file build: `npm run single` writes RefCheck-pitch.html, which opens with a double click (no server, no
 * install). Everything is inlined: one script, one stylesheet, fonts and images as data URLs.
 */
export default defineConfig((env) =>
  mergeConfig((base as (e: typeof env) => UserConfig)(env), {
    build: {
      outDir: 'dist-single',
      assetsInlineLimit: Number.MAX_SAFE_INTEGER,
      cssCodeSplit: false,
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  }),
);
