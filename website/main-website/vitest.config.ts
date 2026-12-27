import { defineConfig } from 'vitest/config';

// Astro `.astro` files are declarative markup (globally coverage-excluded).
// The only unit-testable logic on this site is the build-time data layer under
// src/lib (GraphQL fetchers + fallback/grouping mappers), so coverage is scoped
// to that, plus the site's address config (src/config) and the survey page's
// browser scripts (src/scripts/survey, careers, apps, video-player, home-hero and search, tested under
// jsdom per file); pages, markup
// and static config are excluded.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.ts'],
    coverage: {
      provider: 'v8',
      // Vitest writes NO coverage report when a test fails (reportOnFailure defaults
      // to false), so one red suite deleted this whole workspace's lcov and SonarQube
      // read the silence as 0%.
      reportOnFailure: true,
      reporter: ['text-summary', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/lib/**', 'src/utils/**', 'src/config/**', 'src/scripts/survey/**', 'src/scripts/careers/**', 'src/scripts/apps/**', 'src/scripts/video-player/**', 'src/scripts/home-hero/**', 'src/scripts/search/**'],
      exclude: ['src/pages/**', '**/*.astro', '**/*.config.*', 'src/env.d.ts', '**/__tests__/**'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
