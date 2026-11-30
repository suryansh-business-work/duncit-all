import '@duncit/table/test-setup';
import * as matchers from '@testing-library/jest-dom/matchers';
import { afterEach, expect } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

// The '@testing-library/jest-dom/vitest' auto-extend is unreliable under this
// portal's config; register the matchers explicitly instead.
expect.extend(matchers);

// findBy*/waitFor give up after 1 s by default. Under v8 coverage on CI's two-core
// runner a table that draws its rows from a mocked query can take longer, so a wait
// for a row's actions button missed on one run and passed on the next (2026-11-29:
// LeavePage team approvals). Only a wait that is going to fail anyway takes longer;
// nothing passes that would not otherwise. Same setting as the CRM and Intel consoles.
configure({ asyncUtilTimeout: 5000 });

// React Testing Library: unmount and clean the DOM between tests.
afterEach(() => {
  cleanup();
  // A few tests stub `localStorage` with a partial object; guard the reset.
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.clear === 'function') {
      localStorage.clear();
    }
  } catch {
    /* storage unavailable in this test — nothing to reset */
  }
});

// jsdom doesn't implement matchMedia (the shared ColorModeProvider reads the
// prefers-color-scheme query). Provide a plain (non-mock) no-match stub so it
// survives `vi.restoreAllMocks()` calls inside individual tests.
if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}
