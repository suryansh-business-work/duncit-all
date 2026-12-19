import { Stack } from '@mui/material';
import { useQuery } from '@apollo/client/react';
import { ShortlistCard, useRemoveShortlist, useStrategicTranslation } from '@duncit/strategic-network';
import { DetailsDrawer, EmptyState, QueryGuard } from '@duncit/ui';
import { STRATEGIC_SHORTLISTS, type ShortlistRow } from '../queries';

interface Props {
  anchorId: string;
  onClose: () => void;
}

/** The partners picked out around one centre, by shortlist. */
export default function ShortlistsDrawer({ anchorId, onClose }: Readonly<Props>) {
  const { t } = useStrategicTranslation();
  const { data, loading, error, refetch } = useQuery<{ strategicShortlists: ShortlistRow[] }>(STRATEGIC_SHORTLISTS, { variables: { anchor_id: anchorId }, fetchPolicy: 'network-only' });
  const drop = useRemoveShortlist(() => refetch());
  const lists = data?.strategicShortlists ?? [];
  return (
    <DetailsDrawer open title={t('strategic.shortlist.title')} closeLabel={t('strategic.close')} onClose={onClose}>
      <QueryGuard loading={loading && !data} error={data ? undefined : error}>
        {lists.length === 0 ? <EmptyState compact title={t('strategic.shortlist.empty')} /> : null}
        <Stack component="ul" spacing={1.5} sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {lists.map((list) => (
            <ShortlistCard key={list.id} list={list} members={list.entities} onRemove={() => drop(list)} />
          ))}
        </Stack>
      </QueryGuard>
    </DetailsDrawer>
  );
}
