import type { ReactNode } from 'react';
import { Alert, Box, Skeleton, Stack, Typography } from '@mui/material';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import { DuncitButton } from '@duncit/buttons';
import { EmptyState } from '@duncit/ui';
import { CampaignRow } from './CampaignRow';
import { useTranslation } from './i18n';
import type { PersonCampaign } from './types';

/** How many rows stand in for the list while it loads. */
const PLACEHOLDERS = ['first', 'second', 'third'];

function ListSkeleton({ label }: Readonly<{ label: string }>) {
  return (
    <Stack spacing={1} role="status" aria-label={label} data-testid="campaign-list-loading">
      {PLACEHOLDERS.map((key) => (
        <Skeleton key={key} variant="rounded" height={64} />
      ))}
    </Stack>
  );
}

export interface CampaignListProps {
  rows: readonly PersonCampaign[];
  total: number;
  loading: boolean;
  /** Why they could not be loaded. */
  error: string | null;
  /** One channel is picked, so an empty list is only that channel's. */
  filtered: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  /** Why the next ones could not be loaded. */
  moreError: string | null;
  onLoadMore: () => void;
  onRetry: () => void;
  renderStory: (row: PersonCampaign) => ReactNode;
}

/** The campaigns of one person, newest first, a page at a time. */
export function CampaignList(props: Readonly<CampaignListProps>) {
  const { t } = useTranslation();
  const { rows, loading, error, filtered } = props;
  if (loading && rows.length === 0) return <ListSkeleton label={t('campaignHistory.loading')} />;

  const failure = error && (
    <Alert
      severity="error"
      action={
        <DuncitButton color="inherit" size="small" onClick={props.onRetry}>
          {t('campaignHistory.retry')}
        </DuncitButton>
      }
    >
      {error}
    </Alert>
  );
  if (rows.length === 0) {
    return (
      failure || (
        <EmptyState
          icon={<CampaignOutlinedIcon />}
          title={filtered ? t('campaignHistory.emptyChannelTitle') : t('campaignHistory.emptyTitle')}
          body={filtered ? t('campaignHistory.emptyChannelBody') : t('campaignHistory.emptyBody')}
          compact
          data-testid="campaign-list-empty"
        />
      )
    );
  }
  return (
    <Stack spacing={1.5}>
      {failure}
      <Box component="ul" aria-label={t('campaignHistory.list')} sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1 }}>
        {rows.map((row) => (
          <Box component="li" key={row.id} sx={{ minWidth: 0 }}>
            <CampaignRow row={row} renderStory={props.renderStory} />
          </Box>
        ))}
      </Box>
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="caption" role="status" sx={{ color: 'text.secondary' }}>
          {t('campaignHistory.showing', { vars: { shown: rows.length, total: props.total } })}
        </Typography>
        {props.hasMore && (
          <DuncitButton variant="outlined" size="small" loading={props.loadingMore} onClick={props.onLoadMore} data-testid="campaign-load-more">
            {t('campaignHistory.loadMore')}
          </DuncitButton>
        )}
      </Stack>
      {props.moreError && <Alert severity="error">{props.moreError}</Alert>}
    </Stack>
  );
}
