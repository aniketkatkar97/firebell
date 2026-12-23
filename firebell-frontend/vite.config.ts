import { rmSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/** The MSW worker lives in public/ for dev. Real builds must not ship it. */
function stripMockWorker(enabled: boolean): Plugin {
  return {
    name: 'firebell:strip-mock-worker',
    apply: 'build',
    closeBundle() {
      if (enabled) rmSync('dist/mockServiceWorker.js', { force: true });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const target = env.VITE_API_PROXY_TARGET ?? 'http://localhost:8585';
  return {
    plugins: [react(), tailwindcss(), stripMockWorker(env.VITE_API_MOCKS !== 'true')],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    // Crawl lazy routes up front, so dev never reloads the page to add a discovered dependency.
    optimizeDeps: {
      entries: ['index.html', 'src/**/*.{ts,tsx}', '!src/**/*.test.*', '!src/test/**'],
    },
    server: {
      port: 3000,
      proxy: {
        '/v1': { target, changeOrigin: true },
        '/socket.io': { target, changeOrigin: true, ws: true },
      },
    },
  };
});
