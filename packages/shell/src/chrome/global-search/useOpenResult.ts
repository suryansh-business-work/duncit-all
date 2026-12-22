import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import type { ResultOption } from './types';

/**
 * Opens a result. A page or record of the console the person is in is a route
 * change (no reload, no new sign-in); one of another console is that console's
 * address, because each console is its own app with its own sign-in.
 */
export function useOpenResult(currentPortal: string | undefined, onOpened: () => void) {
  const navigate = useNavigate();
  return useCallback(
    (option: ResultOption, newTab: boolean) => {
      const { portal, url } = option;
      const sameConsole = portal === null || portal === currentPortal;
      onOpened();
      if (sameConsole && !newTab) {
        navigate(option.path);
      } else if (url) {
        if (newTab) globalThis.window.open(url, '_blank', 'noopener,noreferrer');
        else globalThis.window.location.assign(url);
      } else {
        // A page of this console in a new tab: the current address plus the path.
        globalThis.window.open(`${globalThis.window.location.origin}${option.path}`, '_blank', 'noopener,noreferrer');
      }
    },
    [currentPortal, navigate, onOpened]
  );
}
