import { useCallback, useState, type ReactNode } from 'react';
import ReleaseDialog from './ReleaseDialog';
import type { ReleaseRequest } from './useReleaseAction';

/** One release dialog for a page: `open` shows it for a request, `dialog` renders it. */
export function useReleaseDialog(onReleased: () => void): { open: (request: ReleaseRequest) => void; dialog: ReactNode } {
  const [request, setRequest] = useState<ReleaseRequest | null>(null);
  const open = useCallback((next: ReleaseRequest) => setRequest(next), []);
  const close = useCallback(() => setRequest(null), []);
  return {
    open,
    dialog: request && <ReleaseDialog request={request} onClose={close} onReleased={onReleased} />,
  };
}
