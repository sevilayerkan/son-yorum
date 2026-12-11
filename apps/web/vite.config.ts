import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { productionServerUrl } from './src/game/serverUrl';

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), '');
    productionServerUrl(env.VITE_SERVER_URL);
  }
  return {
    plugins: [react(), tailwindcss()],
  };
});
