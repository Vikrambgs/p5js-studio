import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Serves node_modules/p5/lib/p5.min.js at /vendor/p5.min.js during dev
 * and emits it into dist/vendor/p5.min.js on production build so the
 * sandboxed preview iframe loads the exact bundled p5.js version offline.
 */
function p5VendorAssetPlugin(): Plugin {
  const p5SourcePath = path.resolve(import.meta.dirname, 'node_modules/p5/lib/p5.min.js');
  return {
    name: 'p5-vendor-asset',
    configureServer(server) {
      server.middlewares.use('/vendor/p5.min.js', (_req, res, next) => {
        if (!fs.existsSync(p5SourcePath)) {
          next();
          return;
        }
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        fs.createReadStream(p5SourcePath).pipe(res);
      });
    },
    generateBundle() {
      if (fs.existsSync(p5SourcePath)) {
        this.emitFile({
          type: 'asset',
          fileName: 'vendor/p5.min.js',
          source: fs.readFileSync(p5SourcePath),
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), p5VendorAssetPlugin()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/@codemirror') || id.includes('node_modules/codemirror') || id.includes('node_modules/@lezer')) {
            return 'codemirror';
          }
          if (id.includes('node_modules/react')) {
            return 'react-vendor';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
