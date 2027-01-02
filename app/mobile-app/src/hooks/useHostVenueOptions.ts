import { useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';

import { HostVenueOptionsDocument } from '@/graphql/own-venue';
import { graphqlRequest } from '@/services/graphql.client';

export type HostVenueOptions = ResultOf<typeof HostVenueOptionsDocument>['hostVenueOptions'];

/**
 * The venue choice Create Pod may offer; null until the server answers, when
 * the read fails and while `enabled` is off — the choice is never drawn on a
 * guess. mWeb twin: own-venue/useHostVenueOptions.
 */
export function useHostVenueOptions(enabled: boolean): HostVenueOptions | null {
  const [options, setOptions] = useState<HostVenueOptions | null>(null);

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    graphqlRequest(HostVenueOptionsDocument, {}, { auth: true })
      .then((res) => {
        if (active) setOptions(res.hostVenueOptions);
      })
      .catch((error: unknown) => {
        logs.mobileApp.warn('useHostVenueOptions', 'read', { error });
      });
    return () => {
      active = false;
    };
  }, [enabled]);

  return options;
}
