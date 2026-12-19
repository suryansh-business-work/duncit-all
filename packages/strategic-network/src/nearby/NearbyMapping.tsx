import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { QueryGuard } from '@duncit/ui';
import type { NearbyMap } from '../types';
import { NEARBY_MAP } from './nearbyQueries';
import NearbyWorkspace, { type NearbyOptions } from './NearbyWorkspace';

/** Who Duncit already has around one record, by its id in Strategic Onboarding. */
export default function NearbyMapping({ anchorId, ...options }: Readonly<NearbyOptions & { anchorId: string }>) {
  const { data, loading, error } = useQuery<{ strategicNearbyMap: NearbyMap }>(NEARBY_MAP, { variables: { anchor_id: anchorId }, fetchPolicy: 'cache-and-network' });
  // What a search here answered is newer than what was read when the page opened.
  const [found, setFound] = useState<NearbyMap | null>(null);
  const map = found ?? data?.strategicNearbyMap;
  return (
    <QueryGuard loading={loading && !map} error={map ? undefined : error}>
      {map ? <NearbyWorkspace map={map} onMap={setFound} {...options} /> : null}
    </QueryGuard>
  );
}
