import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import type { WebsiteExperiencePreviewInput } from '@duncit/gql-types';
import { EXPERIENCE_PREVIEW, type PreviewData } from '../queries';

/** How long before it runs out a link is made again. */
export const RENEW_BEFORE_MS = 60_000;
const SOONEST_MS = 5_000;

/** How long until a link has to be made again. */
export const renewIn = (expiresAt: string, now: number): number => Math.max(SOONEST_MS, new Date(expiresAt).getTime() - now - RENEW_BEFORE_MS);

/** The address the preview frame opens, made again before it runs out. A new link opens the page again. */
export function usePreviewLink(input: WebsiteExperiencePreviewInput, skip: boolean) {
  const { data, loading, error, refetch } = useQuery<PreviewData>(EXPERIENCE_PREVIEW, { variables: { input }, fetchPolicy: 'no-cache', notifyOnNetworkStatusChange: true, skip });
  const link = data?.websiteExperiencePreview;
  const expiresAt = link?.expires_at;

  useEffect(() => {
    if (!expiresAt) return undefined;
    // A failed renewal shows as the query's own error.
    const timer = setTimeout(() => refetch().catch(() => undefined), renewIn(expiresAt, Date.now()));
    return () => clearTimeout(timer);
  }, [expiresAt, refetch]);

  return { link, loading, error, renew: refetch };
}
