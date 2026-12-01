import { Alert, Box, Stack } from '@mui/material';
import { SectionCard, StatCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useCampaignNumbers } from '../../campaigns/rates';
import GapList from '../../campaigns/social/overview/GapList';
import { gapsOf } from '../../campaigns/social/overview/figures';
import { useFigureFormat } from '../../campaigns/social/overview/useFigureFormat';
import PlatformIcon from '../PlatformIcon';
import { PLATFORM_LABEL } from '../copy';
import type { SocialPostInsight } from './queries';
import { insightTiles } from './tiles';

/** One network's figures of a post, each with what it counts, and why the others are not there. */
export default function NetworkInsightsCard({ insight }: Readonly<{ insight: SocialPostInsight }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const numbers = useCampaignNumbers();
  const format = useFigureFormat();
  const { account_id, account_name, platform, deleted_at, read_at, read_error, figures } = insight;
  const network = t(PLATFORM_LABEL[platform]);
  const account = account_name || t('marketing.campaigns.social.account.gone');
  const read = read_at ? t('marketing.campaigns.social.read.last', { vars: { time: formatDateTime(read_at) } }) : t('marketing.campaigns.social.read.never');
  const tiles = insightTiles({ t, numbers, format, insight });

  return (
    <SectionCard
      title={t('marketing.postInsights.title', { vars: { network } })}
      subtitle={`${account} · ${read}`}
      icon={<PlatformIcon platform={platform} sx={{ color: 'text.secondary' }} />}
    >
      <Stack spacing={2} data-testid={`post-insights-${account_id}`}>
        {deleted_at && <Alert severity="warning">{t('marketing.postInsights.deleted', { vars: { network, time: formatDateTime(deleted_at) } })}</Alert>}
        {read_error && <Alert severity="info">{t('marketing.postInsights.stale', { vars: { why: read_error } })}</Alert>}
        {tiles.length > 0 && (
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)' } }}>
            {tiles.map((tile) => (
              <StatCard key={tile.key} testId={`post-insight-${tile.key}`} label={tile.label} value={tile.value} hint={tile.hint} />
            ))}
          </Box>
        )}
        <GapList gaps={gapsOf(figures)} />
      </Stack>
    </SectionCard>
  );
}
