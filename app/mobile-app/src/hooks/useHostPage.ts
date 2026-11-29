import { useCallback, useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';

import { MobilePublicProfileDocument } from '@/graphql/public-profile';
import { graphqlRequest } from '@/services/graphql.client';

export type HostPageProfile = NonNullable<
  ResultOf<typeof MobilePublicProfileDocument>['publicUserProfile']
>;

/** The name the page leads with: the full name, else first + last, else the handle (mWeb's hostDisplayName). */
export function hostDisplayName(
  host: Pick<HostPageProfile, 'full_name' | 'first_name' | 'last_name' | 'username'>,
): string {
  const joined = [host.first_name, host.last_name].filter(Boolean).join(' ');
  return host.full_name?.trim() || joined || host.username;
}

/**
 * The public host page's profile — `/hosts/:handle` carries the @username or a
 * user id and `publicUserProfile` resolves both. Only an account with the HOST
 * role has a host page, so anything else (or no account) answers `host: null`.
 * Reuses the public-profile document rather than adding one. mWeb twin:
 * host-page/HostPage + queries.
 */
export function useHostPage(handle: string) {
  const [host, setHost] = useState<HostPageProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>();

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(undefined);
    try {
      const data = await graphqlRequest(
        MobilePublicProfileDocument,
        { user_id: handle },
        { auth: true },
      );
      const profile = data.publicUserProfile ?? null;
      setHost(profile?.is_host ? profile : null);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [handle]);

  useEffect(() => {
    // A failure is shown from `error`, which `load` sets itself.
    load().catch(() => undefined);
  }, [load]);

  return { host, isLoading, error, reload: load };
}
