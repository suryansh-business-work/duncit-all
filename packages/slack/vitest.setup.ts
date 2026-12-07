import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';

// Only the jsdom (./mui) suites render; in node there is nothing to unmount.
afterEach(async () => {
  if (typeof document === 'undefined') return;
  const { cleanup } = await import('@testing-library/react');
  cleanup();
});
