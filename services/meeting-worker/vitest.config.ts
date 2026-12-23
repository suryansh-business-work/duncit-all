import { defineConfig } from 'vitest/config';

/** The worker's unit suites. No browser, no PulseAudio, no ffmpeg: all three are faked at their edges. */
export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    include: ['test/**/*.test.ts'],
    setupFiles: ['test/helpers/quiet.ts'],
    coverage: {
      provider: 'v8',
      // Vitest writes NO report when a test fails unless told to; SonarQube would read the silence as 0%.
      reportOnFailure: true,
      reporter: ['text-summary', 'text', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.ts'],
      // The entry point only wires things together; the image's HEALTHCHECK exercises it.
      exclude: ['src/index.ts'],
      thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
    },
  },
});
