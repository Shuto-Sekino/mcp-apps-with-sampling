import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  build: {
    outDir: 'build',
    emptyOutDir: false, // Don't empty the build dir (to preserve tsc output)
    rollupOptions: {
      input: 'dynamic-ui.html',
    },
  },
});
