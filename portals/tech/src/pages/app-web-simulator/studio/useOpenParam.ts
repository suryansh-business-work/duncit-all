import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/** Which record is open, held in the address, so a link or a reload opens the same one. */
export function useOpenParam(name: string) {
  const [params, setParams] = useSearchParams();
  const set = useCallback(
    (id: string | null) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (id) next.set(name, id);
          else next.delete(name);
          return next;
        },
        { replace: true },
      ),
    [name, setParams],
  );
  const open = useCallback((id: string) => set(id), [set]);
  const close = useCallback(() => set(null), [set]);
  return { id: params.get(name), open, close };
}
