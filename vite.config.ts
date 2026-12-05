import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
export default defineConfig({
  plugins: [sveltekit()],
  server: {
    allowedHosts: [
      '10320--bracket-clash--zach.redtail.codes',
      '10320--main--bracket-clash--zach.redtail.codes'
    ]
  }
});
