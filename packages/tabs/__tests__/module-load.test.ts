/**
 * Module-load smoke: every module under `src/` is imported once, each in its
 * own test so one broken module cannot hide the rest.
 *
 * This is a real check, not a coverage trick. Top-level code — gql documents,
 * column definitions, option maps, theme objects, zod schemas, styled
 * components — runs at import time, and a circular import, a missing export or
 * a throw up there is otherwise only ever discovered by a browser opening the
 * page. Nothing else in this workspace's suite loads most of these files at
 * all.
 *
 * Entry points (`main.tsx`) and the test files themselves are excluded: one
 * bootstraps a real React root, and the others register their suites on import.
 */
import { describe, expect, it } from 'vitest';

const modules = import.meta.glob([
  '../src/**/*.{ts,tsx}',
  '!../src/**/*.d.ts',
  '!../src/**/main.tsx',
  '!../src/**/__tests__/**',
  '!../src/**/__mocks__/**',
  '!../src/**/*.{test,spec}.{ts,tsx}',
  '!../src/**/*.cy.{ts,tsx}',
]);

const paths = Object.keys(modules).sort((a, b) => a.localeCompare(b));

describe('every module loads', () => {
  it('has modules to load — an empty glob would make the suite below vacuous', () => {
    expect(paths.length).toBeGreaterThan(0);
  });

  // The first module to load (DuncitTabs) pulls in MUI and the whole @duncit/ui barrel
  // cold: about 5 s here and past Vitest's 5 s default on a two-core CI runner under
  // coverage. The shell and pod-form suites carry the same 30 s for the same reason.
  it.each(paths)(
    'loads %s',
    async (modulePath) => {
      const load = modules[modulePath] as () => Promise<Record<string, unknown>>;

      await expect(load()).resolves.toBeDefined();
    },
    30_000,
  );
});
