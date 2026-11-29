import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      exclude: ['src/demo/**', 'src/**/*.test.ts', 'src/**/*.test.tsx'],
      thresholds: {
        lines: 25,
        branches: 15,
        functions: 20,
        statements: 25,
      },
    },
  },
});
