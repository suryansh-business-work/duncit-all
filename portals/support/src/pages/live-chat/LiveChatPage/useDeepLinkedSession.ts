import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';

/**
 * Open the conversation a link names (`/live-chat?session=<id>`), e.g. the
 * button on a Chat with Us Slack alert.
 *
 * It waits for the session list, then goes through the page's own `open`, so a
 * linked chat is joined on the socket and claimed exactly like a clicked one.
 * It runs once: picking another chat afterwards is not undone by the URL.
 */
export function useDeepLinkedSession(ready: boolean, open: (id: string) => void) {
  const [params] = useSearchParams();
  const pending = useRef(params.get('session'));

  useEffect(() => {
    const id = pending.current;
    if (!ready || !id) return;
    pending.current = null;
    open(id);
  }, [ready, open]);
}
