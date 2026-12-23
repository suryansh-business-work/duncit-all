import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { MenuItem, Stack, TextField } from '@mui/material';
import { useReread } from '../../common/host';
import LoadState from '../../common/LoadState';
import { useReputationCopy } from '../copy';
import GooglePanel from '../google/GooglePanel';
import { REPUTATION_DASHBOARD } from '../reputation.documents';
import { DEFAULT_REPUTATION_PERIOD, REPUTATION_PERIOD_DAYS, reputationWindow, type ReputationPeriod } from '../reputation.rules';
import type { SectionProps } from '../section.types';
import OverviewFigures from './OverviewFigures';

/** The venue's reputation over the last 7, 30 or 90 days, under where its Google Business Profile stands. */
export default function OverviewTab({ venueId, ai }: Readonly<SectionProps>) {
  const { t } = useReputationCopy();
  const reread = useReread();
  const [days, setDays] = useState<ReputationPeriod>(DEFAULT_REPUTATION_PERIOD);
  const window = useMemo(() => reputationWindow(days, new Date()), [days]);
  const { data, error, refetch } = useQuery(REPUTATION_DASHBOARD, { variables: { venue_id: venueId, ...window }, fetchPolicy: 'cache-and-network' });
  const board = data?.venueReputationDashboard;
  return (
    <Stack spacing={2} data-testid="reputation-overview">
      <GooglePanel venueId={venueId} />
      <TextField
        select
        label={t('venueReputation.period.label')}
        value={String(days)}
        onChange={(event) => setDays(Number(event.target.value) as ReputationPeriod)}
        sx={{ maxWidth: 240 }}
      >
        {REPUTATION_PERIOD_DAYS.map((value) => (
          <MenuItem key={value} value={String(value)}>
            {t(`venueReputation.period.days${value}`)}
          </MenuItem>
        ))}
      </TextField>
      <LoadState loading={!board} error={board ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'reputation.dashboard')} testId="reputation-dashboard">
        {board ? <OverviewFigures venueId={venueId} board={board} ai={ai} /> : null}
      </LoadState>
    </Stack>
  );
}
