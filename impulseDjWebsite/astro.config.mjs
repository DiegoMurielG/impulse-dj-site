// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://impulsedmg.uxp.mx',
  vite: {
    plugins: [tailwindcss()],
    server: { proxy: { '/api': 'http://localhost:8080' } },
  },
});
