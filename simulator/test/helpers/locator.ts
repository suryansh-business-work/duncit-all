import { vi } from 'vitest';

type Options = { timeout?: number; state?: string };

/** One element on a fake page: what it is, and everything a step did to it. */
export class FakeLocator {
  /** The selector the element matches, when a test asks whether it is a sensitive one. */
  matches: string | null = null;
  present = 1;
  shown = false;

  readonly click = vi.fn(async (_options?: Options) => undefined);
  readonly dblclick = vi.fn(async (_options?: Options) => undefined);
  readonly hover = vi.fn(async (_options?: Options) => undefined);
  readonly fill = vi.fn(async (_value: string, _options?: Options) => undefined);
  readonly pressSequentially = vi.fn(async (_value: string, _options?: Options) => undefined);
  readonly selectOption = vi.fn(async (_value: unknown, _options?: Options) => []);
  readonly setChecked = vi.fn(async (_checked: boolean, _options?: Options) => undefined);
  readonly press = vi.fn(async (_key: string, _options?: Options) => undefined);
  readonly setInputFiles = vi.fn(async (_file: string, _options?: Options) => undefined);
  readonly scrollIntoViewIfNeeded = vi.fn(async (_options?: Options) => undefined);
  readonly waitFor = vi.fn(async (_options?: Options) => undefined);
  readonly filter = vi.fn((_options: unknown) => this);
  readonly first = vi.fn(() => this);
  readonly nth = vi.fn((_index: number) => this);
  readonly count = vi.fn(async () => this.present);
  readonly isVisible = vi.fn(async () => this.shown);
  readonly evaluate = vi.fn(async (run: (element: unknown, selector: string) => unknown, selector: string, _options?: Options) =>
    run({ matches: (asked: string) => asked === this.matches }, selector),
  );
}
