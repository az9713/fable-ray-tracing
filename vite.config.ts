import { defineConfig } from 'vite';

// base './' keeps the production bundle relocatable (deploy-ready, decision log).
export default defineConfig({
  base: './',
});
