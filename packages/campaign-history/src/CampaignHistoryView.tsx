import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { EmptyState } from '@duncit/ui';
import type { CampaignChannel } from '@duncit/utils';
import { CampaignList } from './CampaignList';
import { CampaignSummaryStrip } from './CampaignSummaryStrip';
import { ChannelFilter } from './ChannelFilter';
import { useTranslation } from './i18n';
import type { PersonCampaign, PersonCampaignSummary } from './types';

/** Everything the screen draws. Where it comes from is the caller's (see `useCampaignHistory`). */
export interface CampaignHistoryState {
  /** Null while it loads, or when it could not be. */
  summary: PersonCampaignSummary | null;
  summaryFailed: boolean;
  rows: readonly PersonCampaign[];
  total: number;
  loading: boolean;
  /** The viewer may not see this person's campaigns. */
  refused: boolean;
  error: string | null;
  hasMore: boolean;
  loadingMore: boolean;
  moreError: string | null;
  onLoadMore: () => void;
  onRetry: () => void;
}

export interface CampaignHistoryViewProps extends CampaignHistoryState {
  /** The channel picked; null is all of them. */
  channel: CampaignChannel | null;
  onChannel: (channel: CampaignChannel | null) => void;
  /** What the person did with one campaign. Asked for only once it is opened. */
  renderStory: (row: PersonCampaign) => ReactNode;
}

/** A person's campaigns: the figures, the channels, and an accordion for each campaign. */
export function CampaignHistoryView({ summary, summaryFailed, refused, channel, onChannel, ...list }: Readonly<CampaignHistoryViewProps>) {
  const { t } = useTranslation();
  if (refused) {
    return (
      <EmptyState
        icon={<LockOutlinedIcon />}
        title={t('campaignHistory.refusedTitle')}
        body={t('campaignHistory.refusedBody')}
        data-testid="campaign-history-refused"
      />
    );
  }
  // Every campaign says which money it is in; the figures above are in the same one.
  const currency = list.rows.find((row) => row.campaign)?.campaign?.stats.currency;
  return (
    <Stack spacing={2} data-testid="campaign-history">
      <Box>
        <Typography component="h2" variant="h6" sx={{ fontWeight: 800 }}>
          {t('campaignHistory.title')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('campaignHistory.subtitle')}
        </Typography>
      </Box>
      <CampaignSummaryStrip summary={summary} failed={summaryFailed} currency={currency} />
      {summary && summary.by_channel.length > 0 && <ChannelFilter summary={summary} value={channel} onChange={onChannel} />}
      <CampaignList {...list} filtered={channel !== null} />
    </Stack>
  );
}
