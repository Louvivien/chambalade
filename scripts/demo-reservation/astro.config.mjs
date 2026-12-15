import { defineConfig } from 'astro/config';
import site from '../../astro.config.mjs';

// La vitrine est un autre site : ne compiler ici que le formulaire de démo.
export default defineConfig({
  ...site,
  srcDir: './scripts/demo-reservation/src',
  integrations: [],
});
