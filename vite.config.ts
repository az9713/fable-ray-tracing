import { defineConfig } from 'vitest/config';

// base './' keeps the production bundle relocatable (deploy-ready, decision log).
export default defineConfig({
  base: './',
  test: {
    // Keep stray tool worktrees/checkouts under .claude/ out of the test run.
    exclude: ['**/node_modules/**', '**/dist/**', '.claude/**'],
  },
});
