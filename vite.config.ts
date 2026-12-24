import { createRequire } from 'node:module';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const require = createRequire(import.meta.url);

function localFileStorePlugin(): Plugin {
  return {
    name: 'lexideck-local-file-store',
    configureServer(server) {
      const { createLocalFileStoreHandler } = require('./scripts/local-file-store.cjs') as {
        createLocalFileStoreHandler: (opts: { dataDir: string }) => {
          handle: (req: unknown, res: unknown) => Promise<boolean>;
        };
      };
      const dataDir =
        process.env.LEXIDECK_DATA_DIR || path.resolve(process.cwd(), 'lexideck-data');
      const store = createLocalFileStoreHandler({ dataDir });
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (!url.startsWith('/api/local-store')) {
          next();
          return;
        }
        store
          .handle(req, res)
          .then((handled) => {
            if (!handled) next();
          })
          .catch((err) => {
            next(err);
          });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localFileStorePlugin()],
  server: {
    host: '127.0.0.1',
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
  },
});
