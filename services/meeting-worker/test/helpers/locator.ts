import { vi } from 'vitest';
import type { ContextLike, LocatorLike, TabLike } from '../../src/meet/chromium.ts';

/** One element (or none) a selector finds on a fake Meet page. */
export class FakeLocator implements LocatorLike {
  matches: number;
  text: string;
  label: string | null;

  constructor(matches = 0, text = '', label: string | null = null) {
    this.matches = matches;
    this.text = text;
    this.label = label;
  }

  readonly count = vi.fn(async () => this.matches);
  readonly first = (): FakeLocator => this;
  readonly click = vi.fn(async (_options?: { timeout?: number }) => undefined);
  readonly fill = vi.fn(async (_value: string, _options?: { timeout?: number }) => undefined);
  readonly press = vi.fn(async (_key: string, _options?: { timeout?: number }) => undefined);
  readonly innerText = vi.fn(async (_options?: { timeout?: number }) => this.text);
  readonly getAttribute = vi.fn(async (_name: string, _options?: { timeout?: number }) => this.label);
  readonly waitFor = vi.fn(async (_options?: { state?: 'visible'; timeout?: number }) => undefined);
}

type Matcher = (selector: string, hasText: RegExp | undefined) => boolean;

/** A browser tab: what each selector finds, and the events it raises. */
export class FakeTab implements TabLike {
  closed = false;
  address = 'https://meet.google.com/abc-defg-hij';
  private readonly found: [Matcher, FakeLocator][] = [];
  private readonly handlers = new Map<string, () => void>();

  /** Elements a selector containing `part` (or a button whose text matches `buttonText`) finds. */
  show(part: string, locator: FakeLocator, buttonText?: string): FakeLocator {
    this.found.push([(selector, hasText) => (buttonText === undefined ? selector.includes(part) : selector === part && Boolean(hasText?.test(buttonText))), locator]);
    return locator;
  }

  readonly locator = vi.fn((selector: string, options?: { hasText?: RegExp }): LocatorLike => {
    const hit = this.found.find(([matcher]) => matcher(selector, options?.hasText));
    return hit ? hit[1] : new FakeLocator(0);
  });

  isClosed(): boolean {
    return this.closed;
  }

  readonly goto = vi.fn(async (_url: string, _options?: unknown) => null);

  url(): string {
    return this.address;
  }

  on(event: string, listener: () => void): this {
    this.handlers.set(event, listener);
    return this;
  }

  raise(event: string): void {
    this.handlers.get(event)?.();
  }
}

/** The saved profile's browser: closing its context is closing the browser. */
export class FakeContext implements ContextLike {
  readonly tabs: FakeTab[] = [];
  private closedListener: (() => void) | null = null;
  /** Sets up the next tab before it is handed out. */
  onTab: (tab: FakeTab) => void = () => undefined;

  readonly newPage = vi.fn(async (): Promise<TabLike> => {
    const tab = new FakeTab();
    this.onTab(tab);
    this.tabs.push(tab);
    return tab;
  });
  readonly close = vi.fn(async () => undefined);

  on(_event: 'close', listener: () => void): this {
    this.closedListener = listener;
    return this;
  }

  /** The browser went away on its own. */
  end(): void {
    this.closedListener?.();
  }
}
