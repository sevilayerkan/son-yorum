import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { productionServerUrl } from './src/game/serverUrl';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (command === 'build') productionServerUrl(env.VITE_SERVER_URL);
  const apiTarget = env.VITE_SERVER_URL || 'http://localhost:3001';
  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        '/admin/api': { target: apiTarget, changeOrigin: true },
      },
    },
  };
});
