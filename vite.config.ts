import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { previewHosts } from './src/lib/preview-hosts';

export default defineConfig({
  plugins: [sveltekit()],
  server: {
    allowedHosts: previewHosts
  }
});
