import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { productionServerUrl } from './src/game/serverUrl';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const serverUrl = process.env.VITE_SERVER_URL ?? env.VITE_SERVER_URL;
  if (command === 'build') productionServerUrl(serverUrl);
  const apiTarget = serverUrl || 'http://localhost:3001';
  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        '/admin/api': { target: apiTarget, changeOrigin: true },
      },
    },
  };
});
