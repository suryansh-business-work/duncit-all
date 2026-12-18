import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import { useMutation, useQuery } from '@apollo/client/react';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitIconButton } from '@duncit/buttons';
import { notifySuccess, useConfirm } from '@duncit/dialogs';
import { attempt, useStrategicTranslation } from '@duncit/strategic-network';
import { DetailsDrawer, EmptyState, QueryGuard } from '@duncit/ui';
import { STRATEGIC_TYPE_KEY } from '@duncit/utils';
import { DELETE_STRATEGIC_SHORTLIST, STRATEGIC_SHORTLISTS, type ShortlistRow } from '../queries';

interface Props {
  anchorId: string;
  onClose: () => void;
}

/** The partners picked out around one centre, by shortlist. */
export default function ShortlistsDrawer({ anchorId, onClose }: Readonly<Props>) {
  const { t } = useStrategicTranslation();
  const { formatDate } = useDateFormat();
  const confirm = useConfirm();
  const { data, loading, error, refetch } = useQuery<{ strategicShortlists: ShortlistRow[] }>(STRATEGIC_SHORTLISTS, { variables: { anchor_id: anchorId }, fetchPolicy: 'network-only' });
  const [remove] = useMutation(DELETE_STRATEGIC_SHORTLIST);
  const lists = data?.strategicShortlists ?? [];

  const drop = async (list: ShortlistRow) => {
    const sure = await confirm({
      title: t('strategic.shortlist.removeTitle'),
      message: t('strategic.shortlist.removeBody'),
      confirmLabel: t('strategic.shortlist.remove', { vars: { name: list.name } }),
      cancelLabel: t('strategic.cancel'),
      destructive: true,
    });
    if (!sure) return;
    await attempt(async () => {
      await remove({ variables: { id: list.id } });
      notifySuccess(t('strategic.shortlist.removed'));
      await refetch();
    });
  };

  return (
    <DetailsDrawer open title={t('strategic.shortlist.title')} closeLabel={t('strategic.close')} onClose={onClose}>
      <QueryGuard loading={loading && !data} error={data ? undefined : error}>
        {lists.length === 0 ? <EmptyState compact title={t('strategic.shortlist.empty')} /> : null}
        <Stack component="ul" spacing={1.5} sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {lists.map((list) => (
            <Card key={list.id} component="li" variant="outlined" data-testid={`shortlist-${list.id}`}>
              <CardContent>
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="subtitle2">{list.name}</Typography>
                  <DuncitIconButton size="small" aria-label={t('strategic.shortlist.remove', { vars: { name: list.name } })} onClick={() => drop(list)}>
                    <DeleteIcon fontSize="small" />
                  </DuncitIconButton>
                </Stack>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {t('strategic.shortlist.by', { vars: { name: list.created_by, date: formatDate(list.created_at) } })}
                </Typography>
                {list.note ? <Typography variant="body2">{list.note}</Typography> : null}
                <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
                  {list.entities.map((entity) => (
                    <Chip key={entity.id} size="small" label={`${entity.name} (${t(STRATEGIC_TYPE_KEY[entity.entity_type])})`} />
                  ))}
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Stack>
      </QueryGuard>
    </DetailsDrawer>
  );
}
