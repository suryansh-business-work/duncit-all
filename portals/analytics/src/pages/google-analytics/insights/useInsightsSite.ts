import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import type { GoogleAnalyticsSite, TrackedWebsite } from '@duncit/gql-types';
import { SITE_PARAM } from '../paths';

/** The website on screen: the one the URL names, or the first with a tag, or the first there is. */
export function useInsightsSite(sites: readonly GoogleAnalyticsSite[]) {
  const [params, setParams] = useSearchParams();
  const asked = params.get(SITE_PARAM);
  const shown = sites.find((row) => row.site === asked) ?? sites.find((row) => row.measurement_id) ?? sites[0] ?? null;

  const choose = useCallback(
    (site: TrackedWebsite) =>
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set(SITE_PARAM, site);
        return next;
      }),
    [setParams],
  );

  return { shown, choose };
}
