import { Box, Stack, Typography } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { isSocialChannel } from '../channels';
import type { T } from '../labels';
import type { CampaignRow, CampaignStats } from '../queries';
import { rateOf, useCampaignNumbers } from '../rates';

interface Stage {
  key: string;
  label: string;
  count: number;
  /** What this stage is a share of, and what that is called. */
  of: number;
  ofLabel: string;
}

/** From whoever follows the accounts to whoever did what the posts were for. Posts are seen by more than followers. */
function postStages(t: T, stats: CampaignStats): Stage[] {
  const followers = t('marketing.campaigns.post.followers');
  const reached = t('marketing.campaigns.post.reached');
  const clicked = t('marketing.common.clicked');
  return [
    { key: 'total', label: followers, count: stats.total, of: stats.total, ofLabel: followers },
    { key: 'opened', label: reached, count: stats.opened, of: stats.total, ofLabel: followers },
    { key: 'clicked', label: clicked, count: stats.clicked, of: stats.opened, ofLabel: reached },
    { key: 'conversions', label: t('marketing.campaigns.column.conversions'), count: stats.conversions, of: stats.clicked, ofLabel: clicked },
  ];
}

/** From everybody in the audience to whoever did what it was for; each a share of the stage it comes from. */
function messageStages(t: T, stats: CampaignStats): Stage[] {
  const audience = t('marketing.common.audience');
  const reach = t('marketing.campaigns.column.reach');
  const sent = t('marketing.common.sent');
  const delivered = t('marketing.campaigns.column.delivered');
  const clicked = t('marketing.common.clicked');
  return [
    { key: 'total', label: audience, count: stats.total, of: stats.total, ofLabel: audience },
    { key: 'reachable', label: reach, count: stats.reachable, of: stats.total, ofLabel: audience },
    { key: 'sent', label: sent, count: stats.sent, of: stats.reachable, ofLabel: reach },
    { key: 'delivered', label: delivered, count: stats.delivered, of: stats.sent, ofLabel: sent },
    { key: 'opened', label: t('marketing.campaigns.column.opened'), count: stats.opened, of: stats.delivered, ofLabel: delivered },
    { key: 'clicked', label: clicked, count: stats.clicked, of: stats.delivered, ofLabel: delivered },
    { key: 'conversions', label: t('marketing.campaigns.column.conversions'), count: stats.conversions, of: stats.clicked, ofLabel: clicked },
  ];
}

export const funnelStages = (t: T, { channel, stats }: Pick<CampaignRow, 'channel' | 'stats'>): Stage[] =>
  isSocialChannel(channel) ? postStages(t, stats) : messageStages(t, stats);

/** How far a campaign got: each bar against the whole audience, each rate against the stage before it. */
export default function CampaignFunnel({ campaign }: Readonly<{ campaign: CampaignRow }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { total } = campaign.stats;
  return (
    <SectionCard title={t('marketing.campaigns.detail.funnel')}>
      <Stack component="ol" spacing={1.25} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {funnelStages(t, campaign).map(({ key, label, count, of, ofLabel }, position) => (
          <Box component="li" key={key} data-testid={`funnel-${key}`}>
            <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2">{label}</Typography>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'baseline' }}>
                <Typography variant="body2" sx={{ fontWeight: 'fontWeightBold' }}>
                  {numbers.count(count)}
                </Typography>
                {position > 0 && (
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {t('marketing.campaigns.detail.shareOf', { vars: { rate: numbers.percent(rateOf(count, of)), stage: ofLabel } })}
                  </Typography>
                )}
              </Stack>
            </Stack>
            <Box aria-hidden sx={{ height: 8, borderRadius: 1, bgcolor: 'action.hover', overflow: 'hidden' }}>
              <Box sx={{ height: '100%', width: `${Math.min(1, rateOf(count, total) ?? 0) * 100}%`, bgcolor: 'primary.main', borderRadius: 1 }} />
            </Box>
          </Box>
        ))}
      </Stack>
    </SectionCard>
  );
}
