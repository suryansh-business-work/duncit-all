import { Box, List, ListItem, ListItemText, Typography } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { waMoney } from '../helpers';
import { percent } from './deliveryHelpers';
import type { DeliveryStatsData } from './queries';

interface Props {
  failures: DeliveryStatsData['failure_reasons'];
  campaigns: DeliveryStatsData['campaigns'];
  currency: string;
}

/** Why messages failed, most common first, and how each campaign did. */
export default function DeliveryBreakdown({ failures, campaigns, currency }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
      <SectionCard title={t('waDelivery.stats.topFailures')}>
        {failures.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('waDelivery.stats.noFailures')}
          </Typography>
        ) : (
          <List dense disablePadding>
            {failures.map((failure) => (
              <ListItem key={`${failure.code}-${failure.reason}`} disableGutters divider>
                <ListItemText
                  primary={failure.reason || t('waDelivery.stats.noReason')}
                  secondary={[failure.code, t('waDelivery.stats.times', { vars: { count: failure.count } })].filter(Boolean).join(' · ')}
                />
              </ListItem>
            ))}
          </List>
        )}
      </SectionCard>
      <SectionCard title={t('waDelivery.stats.campaigns')}>
        <List dense disablePadding>
          {campaigns.map((campaign) => (
            <ListItem key={`${campaign.provider}-${campaign.campaign}-${campaign.template}`} disableGutters divider>
              <ListItemText
                primary={campaign.campaign || campaign.template}
                secondary={[
                  `${t('waDelivery.stats.accepted')} ${campaign.accepted}`,
                  `${t('waDelivery.stats.deliveryRate')} ${percent(t, campaign.delivery_rate)}`,
                  `${t('waDelivery.stats.readRate')} ${percent(t, campaign.read_rate)}`,
                  `${t('waDelivery.stats.failed')} ${campaign.failed}`,
                  waMoney(campaign.estimated_cost, currency),
                ].join(' · ')}
              />
            </ListItem>
          ))}
        </List>
      </SectionCard>
    </Box>
  );
}
