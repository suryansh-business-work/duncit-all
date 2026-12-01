import { afterEach, beforeEach, vi } from 'vitest';
import { PERSONAL_FIELDS, SENSITIVE_FIELDS, installGuard, type GuardOptions } from '../../src/browser/pageGuard.ts';

/**
 * The guard in one jsdom page. A page keeps its listeners and observers for as
 * long as it lives, so each test gets them back off: what one test installed
 * must not answer in the next.
 */

export const MARK = 'data-sim-mask';
export const SELECTORS = { sensitive: SENSITIVE_FIELDS, personal: PERSONAL_FIELDS };

let observers: MutationObserver[] = [];
let installs = 0;

beforeEach(() => {
  const Observer = globalThis.MutationObserver;
  vi.stubGlobal(
    'MutationObserver',
    class extends Observer {
      constructor(callback: MutationCallback) {
        super(callback);
        observers.push(this);
      }
    },
  );
});

const listeners: Parameters<Document['removeEventListener']>[] = [];

beforeEach(() => {
  const add = document.addEventListener.bind(document);
  vi.spyOn(document, 'addEventListener').mockImplementation((...args: Parameters<Document['addEventListener']>) => {
    listeners.push(args as Parameters<Document['removeEventListener']>);
    add(...args);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const observer of observers) observer.disconnect();
  observers = [];
  for (const args of listeners.splice(0)) document.removeEventListener(...args);
  document.documentElement.replaceChildren(document.createElement('head'), document.createElement('body'));
  Reflect.deleteProperty(document, 'adoptedStyleSheets');
  vi.unstubAllGlobals();
});

export interface Installed {
  /** Where the guard says it is running. */
  flag: string;
  /** Everything it reported, as it was sent. */
  sent: string[];
  reports: () => Record<string, unknown>[];
}

/** Installs the guard afresh, under a flag and a binding of this test's own. */
export function guard(options: Partial<Omit<GuardOptions, 'binding'>> = {}): Installed {
  installs += 1;
  const flag = `guard-${installs}`;
  const binding = `report-${installs}`;
  const sent: string[] = [];
  vi.stubGlobal(binding, (payload: string) => sent.push(payload));
  installGuard({ maskPersonalText: true, selectors: [], ...options, binding }, SELECTORS, flag);
  return { flag, sent, reports: () => sent.map((payload) => JSON.parse(payload) as Record<string, unknown>) };
}

/** Puts this in the page; its first element. */
export function show(html: string): Element {
  document.body.innerHTML = html;
  const first = document.body.firstElementChild;
  if (!first) throw new Error('Nothing is shown');
  return first;
}

/** The page has told its observers what changed. */
export const observed = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

export const isMasked = (element: Element | null | undefined): boolean => element?.hasAttribute(MARK) ?? false;
