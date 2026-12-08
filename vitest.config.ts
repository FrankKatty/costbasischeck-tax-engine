import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/tax-engine/src/**/*.test.ts'],
  },
});
