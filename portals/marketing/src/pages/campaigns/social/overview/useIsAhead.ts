import { useEffect, useState } from 'react';

/** Whether a moment is still to come. Says so until it has, and not longer. */
export function useIsAhead(moment: number): boolean {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, moment - Date.now()));
    return () => clearTimeout(timer);
  }, [moment]);
  return moment > now;
}
