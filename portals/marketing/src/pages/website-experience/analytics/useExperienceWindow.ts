import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { WebsiteExperienceAnalyticsInput } from '@duncit/gql-types';
import { useAnalyticsWindow } from '../../analytics-shared/useAnalyticsWindow';
import { SITES, type Site } from '../types';

const PARAM = 'sites';

/** The days and the websites the figures are of, kept in the address. No website picked is all of them. */
export function useExperienceWindow(id?: string) {
  const range = useAnalyticsWindow();
  const [params, setParams] = useSearchParams();
  const asked = params.get(PARAM) ?? '';
  const sites = useMemo<Site[]>(() => SITES.filter((site) => asked.split(',').includes(site)), [asked]);
  const { from, to } = range.input;

  const chooseSites = useCallback(
    (next: readonly Site[]) => {
      const query = new URLSearchParams(params);
      if (next.length > 0) query.set(PARAM, next.join(','));
      else query.delete(PARAM);
      setParams(query, { replace: true });
    },
    [params, setParams],
  );
  const asking = useMemo<WebsiteExperienceAnalyticsInput>(() => ({ from, to, ...(id && { id }), ...(sites.length > 0 && { sites }) }), [from, id, sites, to]);
  // The address changes inside a React transition. A query read straight from it goes back and forth between the
  // old window and the new one, asking again each time, until the move is done. So it follows one commit later.
  const [input, setInput] = useState(asking);
  useEffect(() => setInput(asking), [asking]);

  return { range, sites, chooseSites, input };
}

export type ExperienceWindow = ReturnType<typeof useExperienceWindow>;
