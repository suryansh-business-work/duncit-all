import { useCallback } from 'react';
import { useNavigate } from 'react-router';

/** Back to the page this one was opened from; `fallback` for a deep link, which has none. Native twin: useGoBack. */
export function useGoBack(fallback = '/'): () => void {
  const navigate = useNavigate();
  return useCallback(() => {
    const idx = Number((globalThis.history.state as { idx?: number })?.idx ?? 0);
    if (idx > 0) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, fallback]);
}
