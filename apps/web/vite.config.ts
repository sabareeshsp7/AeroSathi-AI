import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'aerosathi-offline-shell',
      apply: 'build',
      generateBundle(_, bundle) {
        const shell = [
          '/index.html',
          '/manifest.webmanifest',
          '/icon-192.png',
          '/icon-512.png',
          ...Object.keys(bundle)
            .filter((name) => name.startsWith('assets/'))
            .map((name) => '/' + name),
        ];
        const worker = readFileSync(new URL('./pwa-worker.js', import.meta.url), 'utf8');
        const version = createHash('sha256')
          .update(JSON.stringify(shell))
          .update(worker)
          .digest('hex')
          .slice(0, 12);
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: worker
            .replace('/*__SHELL__*/ []', JSON.stringify(shell))
            .replace('__VERSION__', version),
        });
      },
    },
  ],
  resolve: { dedupe: ['react', 'react-dom'] },
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:7071' } },
});
