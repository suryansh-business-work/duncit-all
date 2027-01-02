import { useCallback, useEffect, useState } from 'react';

/** The one notice on screen, fed by a window event; a new one replaces it.
 * Closing only hides it: the words stay while it fades out. */
export function useNoticeEvent<T extends { message: string }>(event: string) {
  const [item, setItem] = useState<T | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<T>).detail;
      if (!detail?.message?.trim()) return;
      setItem(detail);
      setOpen(true);
    };
    globalThis.addEventListener(event, handler);
    return () => globalThis.removeEventListener(event, handler);
  }, [event]);

  const close = useCallback(() => setOpen(false), []);
  return { item, open, close };
}
