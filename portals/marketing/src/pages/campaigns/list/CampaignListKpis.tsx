import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Skeleton, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { KpiGrid } from '../../analytics-shared/AnalyticsLayout';
import { presetRange } from '../../analytics-shared/useAnalyticsWindow';
import { isSocialChannel, type CampaignChannel } from '../channels';
import { messageTiles, postTiles } from '../dashboard/figure-tiles';
import { CAMPAIGN_HEADLINE, type CampaignHeadline } from '../dashboard/queries';
import { useCampaignNumbers } from '../rates';
import { dayWindow } from '../time';

/** The strip above a list counts the last this many days. */
const DAYS = 30;

/** What these channels did lately, above their campaigns. Null until it answers; the list below does not wait for it. */
export default function CampaignListKpis({ channels }: Readonly<{ channels: readonly CampaignChannel[] }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const format = useDateFormat({ timeZoneAware: true });
  // Once per visit: a window that moved with every render would be asked for again each time.
  const variables = useMemo(() => ({ ...dayWindow(format, presetRange(DAYS, new Date())), channels }), [channels, format]);
  const { data, error } = useQuery<{ campaignDashboard: CampaignHeadline }>(CAMPAIGN_HEADLINE, { variables, fetchPolicy: 'no-cache' });

  if (error) return <Alert severity="warning">{parseApiError(error, t('marketing.campaigns.kpi.loadFailed'))}</Alert>;
  if (!data) return <Skeleton variant="rounded" height={96} data-testid="campaign-kpis-loading" />;
  const headline = data.campaignDashboard;
  const tiles = channels.every(isSocialChannel) ? postTiles(t, numbers, headline) : messageTiles(t, numbers, headline, channels.includes('WHATSAPP'));
  return (
    <Stack spacing={1}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('marketing.campaigns.kpi.lastDays', { vars: { days: DAYS } })}
      </Typography>
      <KpiGrid tiles={tiles} />
    </Stack>
  );
}
