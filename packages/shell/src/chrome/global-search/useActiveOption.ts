import { useCallback, useEffect, useState, type KeyboardEvent } from 'react';
import type { ResultOption } from './types';

/**
 * Which row the arrow keys are on. The input keeps focus the whole time (the
 * list is a listbox the input controls), so screen readers follow
 * `aria-activedescendant` and the person never has to Tab into the results.
 */
export function useActiveOption(options: readonly ResultOption[], onChoose: (option: ResultOption, newTab: boolean) => void) {
  const [index, setIndex] = useState(0);
  // A new list starts at its first row.
  useEffect(() => setIndex(0), [options]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (options.length === 0) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setIndex((current) => (current + step + options.length) % options.length);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        onChoose(options[index], event.ctrlKey || event.metaKey);
      }
    },
    [index, onChoose, options]
  );

  return { index, setIndex, onKeyDown };
}
