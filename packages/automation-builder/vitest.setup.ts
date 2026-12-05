import '@duncit/table/test-setup';
import * as matchers from '@testing-library/jest-dom/matchers';
import { afterEach, expect, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

expect.extend(matchers);

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// jsdom has no matchMedia (the colour-mode provider reads prefers-color-scheme).
if (!globalThis.matchMedia) {
  globalThis.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof globalThis.matchMedia;
}

// jsdom elements have no scrollTo; MUI menus and the transcript call it.
if (!Element.prototype.scrollTo) {
  Element.prototype.scrollTo = vi.fn();
}

// React Flow measures its viewport with ResizeObserver, which jsdom lacks.
class ResizeObserverStub {
  observe(): void {
    // jsdom has no layout to observe
  }

  unobserve(): void {
    // nothing observed
  }

  disconnect(): void {
    // nothing observed
  }
}

if (globalThis.ResizeObserver === undefined) {
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
}

// jsdom reports zero sizes; give elements a nominal one so the canvas lays out.
const DIMENSIONS: Record<string, number> = { offsetWidth: 800, offsetHeight: 600, clientWidth: 800, clientHeight: 600 };
for (const [property, value] of Object.entries(DIMENSIONS)) {
  Object.defineProperty(globalThis.HTMLElement.prototype, property, { configurable: true, get: () => value });
}
