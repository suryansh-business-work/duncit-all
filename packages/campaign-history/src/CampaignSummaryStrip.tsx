import type { ComponentType } from 'react';
import { Alert, Box, type SvgIconProps } from '@mui/material';
import AdsClickIcon from '@mui/icons-material/AdsClick';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import DraftsOutlinedIcon from '@mui/icons-material/DraftsOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import UnsubscribeOutlinedIcon from '@mui/icons-material/UnsubscribeOutlined';
import { StatCard } from '@duncit/ui';
import { campaignSummaryTiles, type CampaignTile } from '@duncit/utils';
import type { PersonCampaignSummary } from './types';
import { useCampaignWords } from './words';

const LOOKS: Readonly<Record<CampaignTile['id'], { Icon: ComponentType<SvgIconProps>; color: string }>> = {
  campaigns: { Icon: CampaignOutlinedIcon, color: 'primary.main' },
  opened: { Icon: DraftsOutlinedIcon, color: 'info.main' },
  clicked: { Icon: AdsClickIcon, color: 'info.main' },
  unsubscribed: { Icon: UnsubscribeOutlinedIcon, color: 'warning.main' },
  conversions: { Icon: TaskAltOutlinedIcon, color: 'success.main' },
  revenue: { Icon: PaymentsOutlinedIcon, color: 'success.main' },
  last: { Icon: ScheduleOutlinedIcon, color: 'text.secondary' },
};

const NOTHING_YET: PersonCampaignSummary = { campaigns: 0, sent: 0, opened: 0, clicked: 0, unsubscribed: 0, conversions: 0, revenue: 0, by_channel: [] };

interface Props {
  /** Null while it loads, or when it could not be. */
  summary: PersonCampaignSummary | null;
  failed: boolean;
  /** The symbol revenue is in; the default one when not given. */
  currency?: string;
}

/** A person's campaigns in a few figures, over the list of them. */
export function CampaignSummaryStrip({ summary, failed, currency }: Readonly<Props>) {
  const words = useCampaignWords(currency);
  if (failed && !summary) return <Alert severity="warning">{words.t('campaignHistory.summaryFailed')}</Alert>;
  return (
    <Box
      role="group"
      aria-label={words.t('campaignHistory.summary.label')}
      sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 1.5 }}
      data-testid="campaign-summary"
    >
      {campaignSummaryTiles(summary ?? NOTHING_YET, words).map(({ id, label, value, hint }) => {
        const { Icon, color } = LOOKS[id];
        return (
          <StatCard
            key={id}
            label={label}
            value={value}
            hint={summary && hint}
            icon={<Icon fontSize="small" />}
            iconColor={color}
            valueVariant="h6"
            loading={!summary}
            testId={`campaign-summary-${id}`}
          />
        );
      })}
    </Box>
  );
}
