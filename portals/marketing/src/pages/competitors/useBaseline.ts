import { useEffect } from 'react';

/**
 * Start a form again when what is saved has changed, and only then. The pages ask
 * the server again while accounts are read, and an answer that says the same must
 * not take away what somebody is typing.
 */
export function useBaseline<T>(saved: T, reset: (values: T) => void): void {
  const said = JSON.stringify(saved);
  useEffect(() => {
    reset(JSON.parse(said) as T);
  }, [said, reset]);
}
