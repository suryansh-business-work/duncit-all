import { Stack } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { KpiGrid } from '../../../analytics-shared/AnalyticsLayout';
import { useCampaignNumbers } from '../../rates';
import type { ContentPanelProps } from '../../registry';
import LeftOutCard from '../../whatsapp/LeftOutCard';
import { shownTiles } from './app-tiles';

/** Who a popup or a status is shown to, until when, and who was left out and why. A draft has none of it. */
export default function ShownOverview({ detail }: Readonly<ContentPanelProps>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { campaign, skips } = detail;
  if (campaign.state === 'DRAFT') return null;
  return (
    <Stack spacing={2}>
      <KpiGrid tiles={shownTiles({ t, numbers, campaign, formatDateTime })} />
      <LeftOutCard skips={skips} />
    </Stack>
  );
}
