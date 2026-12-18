import { useCallback, useState } from 'react';
import type { DuncitTabItem, DuncitTabsState } from '@duncit/tabs';

/**
 * A tool's tab selection held by the mounting app (its URL), so a reload or a
 * pasted link lands on the same tab. `value` is the raw param, `null` when the
 * URL carries none.
 */
export interface ToolTabControl {
  value: string | null;
  onChange: (next: string) => void;
}

interface Options<T extends string> {
  items: readonly DuncitTabItem<T>[];
  fallback: T;
  /** The host's URL-held selection; without it the tool keeps its own. */
  control?: ToolTabControl;
}

/**
 * `<DuncitTabs>`'s controlled contract for a tool that does not own the router:
 * the host's selection when it passes one, else the tool's own state. A value
 * the strip no longer offers resolves to `fallback`, as `useTabParam` does.
 */
export function useToolTab<T extends string>({ items, fallback, control }: Readonly<Options<T>>): DuncitTabsState<T> {
  const [own, setOwn] = useState<string | null>(null);
  const raw = control ? control.value : own;
  const value = items.find((item) => item.value === raw)?.value ?? fallback;
  const hostChange = control?.onChange;
  const onChange = useCallback((next: T) => (hostChange ?? setOwn)(next), [hostChange]);
  return { items, value, onChange };
}
