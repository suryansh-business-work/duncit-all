import { defineConfig } from 'vitest/config';

/** The worker's unit suites. No browser, no ffmpeg: both are faked at their edges. */
export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // Vitest writes NO report when a test fails unless told to; SonarQube would read the silence as 0%.
      reportOnFailure: true,
      reporter: ['text-summary', 'text', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.ts'],
      // Entry points that only wire things together, exercised by the image build and the smoke test.
      exclude: ['src/index.ts', 'src/render/bundle.ts'],
      thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
    },
  },
});
