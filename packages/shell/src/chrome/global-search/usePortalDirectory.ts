import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { MY_PORTAL_ACCESS, type PortalAccessEntry } from '../jump-to-portal/queries';

export interface PortalAddress {
  name: string;
  url: string;
}

/**
 * The consoles this person can open, by key, with the address each lives at —
 * the same answer Jump to Portal uses, so a page offered here is one the login
 * will let them into. Read only while the search is open.
 */
export function usePortalDirectory(open: boolean): ReadonlyMap<string, PortalAddress> {
  const { data } = useQuery<{ myPortalAccess: PortalAccessEntry[] }>(MY_PORTAL_ACCESS, { skip: !open, fetchPolicy: 'cache-first' });
  return useMemo(
    () => new Map((data?.myPortalAccess ?? []).filter((portal) => portal.has_access).map((portal) => [portal.key, { name: portal.name, url: portal.url }])),
    [data]
  );
}
