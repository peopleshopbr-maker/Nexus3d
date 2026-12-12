import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import type { Plugin, ViteDevServer, PreviewServer } from 'vite';
import { defineConfig } from 'vite';

function effectCraftWasmHeadersPlugin(): Plugin {
  const applyHeaders = (
    middlewares: ViteDevServer['middlewares'] | PreviewServer['middlewares'],
  ) => {
    middlewares.use((req, res, next) => {
      const url = (req.url ?? '').split('?')[0];

      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
      res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (url.endsWith('.wasm')) {
        res.setHeader('Content-Type', 'application/wasm');
        res.setHeader('Cache-Control', 'no-cache');
      }

      next();
    });
  };

  return {
    name: 'effectcraft-wasm-headers',
    configureServer(server) {
      applyHeaders(server.middlewares);
    },
    configurePreviewServer(server) {
      applyHeaders(server.middlewares);
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      effectCraftWasmHeadersPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
      {
        name: 'dedupe-three-draco-basis-assets',
        enforce: 'pre',
        transform(code, id) {
          const normId = id.replace(/\\/g, '/');
          if (normId.endsWith('three/examples/jsm/loaders/DRACOLoader.js')) {
            const rewritten = code
              .replace(
                /new URL\(\s*['"]\.\.\/libs\/draco\/gltf\/(draco_[^'"]+)['"]\s*,\s*import\.meta\.url\s*\)\.toString\(\)/g,
                `'/draco/$1'`,
              )
              .replace(
                /new URL\(\s*['"]\.\.\/libs\/draco\/(draco_[^'"]+)['"]\s*,\s*import\.meta\.url\s*\)\.toString\(\)/g,
                `'/draco/$1'`,
              );
            return { code: rewritten, map: null };
          }
          if (normId.endsWith('three/examples/jsm/loaders/KTX2Loader.js')) {
            const rewritten = code.replace(
              /new URL\(\s*['"]\.\.\/libs\/basis\/(basis_[^'"]+)['"]\s*,\s*import\.meta\.url\s*\)\.toString\(\)/g,
              `'/basis/$1'`,
            );
            return { code: rewritten, map: null };
          }
          return null;
        },
      },
    ],
    assetsInclude: ['**/*.wasm', '**/*.glb', '**/*.gltf'],
    worker: {
      format: 'es' as const,
    },
    resolve: {
      dedupe: ['react', 'react-dom', 'three'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      chunkSizeWarningLimit: 1000,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'three-vendor', test: /node_modules[\\/]three/, priority: 20 },
              { name: 'react-vendor', test: /node_modules[\\/]react/, priority: 15 },
              { name: 'vendor', test: /node_modules/, priority: 10 },
            ],
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as any,
      cors: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
