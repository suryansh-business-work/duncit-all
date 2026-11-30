import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { PLATFORMS } from '../social-accounts-page/copy';
import type { SocialPlatform } from '../social-accounts-page/queries';

const PARAM = 'platform';

/** The network a `?platform=` value names; anything else — absent, unknown, lower case — is every network. */
export const platformOf = (value: string | null): SocialPlatform | null => PLATFORMS.find((platform) => platform === value) ?? null;

/**
 * The Social Calendar's network filter, kept in `?platform=` so a reload or a
 * shared link opens the same view. Other parameters on the page (a connect
 * coming back, say) are left as they are, and a change replaces the history
 * entry: stepping through networks is not a trail worth Back-buttoning through.
 */
export function usePlatformParam() {
  const [params, setParams] = useSearchParams();
  const platform = platformOf(params.get(PARAM));

  const choosePlatform = useCallback(
    (next: SocialPlatform | null) => {
      setParams(
        (current) => {
          const query = new URLSearchParams(current);
          if (next) query.set(PARAM, next);
          else query.delete(PARAM);
          return query;
        },
        { replace: true }
      );
    },
    [setParams]
  );

  return { platform, choosePlatform };
}
