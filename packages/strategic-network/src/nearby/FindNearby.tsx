import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useMutation, useQuery } from '@apollo/client/react';
import { notify, notifySuccess } from '@duncit/dialogs';
import { QueryGuard } from '@duncit/ui';
import { answerOf, attempt } from '../attempt';
import { FindNearbyForm, type NearbyMapValues } from '../forms/find-nearby';
import { useTranslation } from '../i18n';
import type { NearbyCentres, NearbyMap } from '../types';
import { FIND_NEARBY, NEARBY_CENTRES } from './nearbyQueries';

interface Props {
  map: NearbyMap;
  /** The list as the server made it. A lead's record can become its partner's, so it may carry another id. */
  onFound: (map: NearbyMap) => void;
  onCancel?: () => void;
}

/** Offers the addresses on record and looks around the chosen one. They are read only once this is open: each read is audited. */
export default function FindNearby({ map, onFound, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const anchorId = map.anchor.id;
  const { data, loading, error, refetch } = useQuery<{ strategicNearbyCentres: NearbyCentres }>(NEARBY_CENTRES, { variables: { anchor_id: anchorId }, fetchPolicy: 'no-cache' });
  const [find] = useMutation<{ findStrategicNearby: NearbyMap }>(FIND_NEARBY);
  const centres = data?.strategicNearbyCentres;

  const submit = (values: NearbyMapValues) =>
    attempt(async () => {
      // This screen narrows by category in the table, so the list itself always holds every category.
      const { findStrategicNearby: found } = answerOf(await find({ variables: { input: { anchor_id: anchorId, ...values, category_ids: [] } } }));
      if (found.status === 'UNRESOLVED') notify(t('strategic.nearby.verify.title'), 'warning');
      else notifySuccess(t('strategic.nearby.found', { count: found.total }));
      onFound(found);
    });

  return (
    <Card variant="outlined" component="section" aria-label={t('strategic.nearby.centre.pick')}>
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {map.status === 'NEVER' ? `${t('strategic.nearby.never')} ${t('strategic.nearby.onlyExisting')}` : t('strategic.nearby.onlyExisting')}
          </Typography>
          <QueryGuard loading={loading && !centres} error={centres ? undefined : error}>
            {centres ? (
              <FindNearbyForm
                key={centres.options.map((option) => option.key).join('|')}
                map={map}
                centres={centres}
                reading={loading}
                onSubmit={submit}
                onReadAgain={() => attempt(() => refetch({ anchor_id: anchorId, refresh: true }))}
                onCancel={onCancel}
              />
            ) : null}
          </QueryGuard>
        </Stack>
      </CardContent>
    </Card>
  );
}
