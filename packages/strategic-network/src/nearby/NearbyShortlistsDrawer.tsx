import { Stack } from '@mui/material';
import { useQuery } from '@apollo/client/react';
import { DetailsDrawer, EmptyState, QueryGuard } from '@duncit/ui';
import { useTranslation } from '../i18n';
import ShortlistCard from '../shortlists/ShortlistCard';
import { useRemoveShortlist } from '../shortlists/useRemoveShortlist';
import type { NearbyShortlist } from '../types';
import { NEARBY_SHORTLISTS } from './nearbyQueries';

interface Props {
  anchorId: string;
  canManage: boolean;
  onClose: () => void;
}

/** Everybody picked out around one record, by shortlist. */
export default function NearbyShortlistsDrawer({ anchorId, canManage, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ strategicNearbyShortlists: NearbyShortlist[] }>(NEARBY_SHORTLISTS, { variables: { anchor_id: anchorId }, fetchPolicy: 'network-only' });
  const drop = useRemoveShortlist(() => refetch());
  const lists = data?.strategicNearbyShortlists ?? [];
  return (
    <DetailsDrawer open title={t('strategic.shortlist.title')} closeLabel={t('strategic.close')} onClose={onClose}>
      <QueryGuard loading={loading && !data} error={data ? undefined : error}>
        {lists.length === 0 ? <EmptyState compact title={t('strategic.shortlist.empty')} /> : null}
        <Stack component="ul" spacing={1.5} sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {lists.map((list) => (
            <ShortlistCard key={list.id} list={list} members={list.records} onRemove={canManage ? () => drop(list) : undefined} />
          ))}
        </Stack>
      </QueryGuard>
    </DetailsDrawer>
  );
}
