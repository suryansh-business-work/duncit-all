import { Box, Stack, Typography } from '@mui/material';
import type { WebsiteCampaign } from '@duncit/gql-types';
import { EM_DASH } from '@duncit/table';
import { InfoRow, SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { siteNames } from '../../website-experience/copy/words';
import ComponentsCard from '../../website-experience/detail/ComponentsCard';
import type { Lifecycle } from '../../website-experience/lifecycle/useLifecycle';
import { GOAL_LABEL, OBJECTIVE_LABEL } from '../copy';
import VariantsCard from './VariantsCard';

interface Props {
  campaign: WebsiteCampaign;
  canPick: boolean;
  busy: boolean;
  change: Lifecycle['change'];
}

/** What the campaign is, when it runs, and what it puts on the websites. */
export default function CampaignOverviewTab({ campaign, canPick, busy, change }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const when = (moment: string | null | undefined, empty: string) => (moment ? formatDateTime(moment) : empty);
  const facts: [string, string][] = [
    [t('marketing.websiteExperience.websites'), siteNames(t, campaign.sites) || EM_DASH],
    [t('marketing.websiteCampaigns.form.objective'), t(OBJECTIVE_LABEL[campaign.objective])],
    [t('marketing.websiteCampaigns.form.goal'), t(GOAL_LABEL[campaign.goal])],
    [t('marketing.websiteExperience.startsAt'), when(campaign.starts_at, t('marketing.websiteCampaigns.form.startsOnPublish'))],
    [t('marketing.websiteExperience.endsAt'), when(campaign.ends_at, t('marketing.websiteCampaigns.form.runsOn'))],
    [t('marketing.websiteExperience.timezone'), campaign.timezone],
    [t('marketing.websiteExperience.priority'), String(campaign.priority)],
    [t('marketing.websiteCampaigns.form.utm'), campaign.utm_campaign || EM_DASH],
    [t('marketing.websiteExperience.version.number'), String(campaign.version)],
    [t('marketing.websiteExperience.version.live'), campaign.live_version ? String(campaign.live_version) : EM_DASH],
    [t('marketing.websiteExperience.publishedAt'), when(campaign.published_at, EM_DASH)],
    [t('marketing.websiteExperience.updated'), formatDateTime(campaign.updated_at)],
  ];
  // Visitors are still held to the dates that were published.
  const liveDiffers = Boolean(campaign.live_version) && campaign.has_unpublished_changes;

  return (
    <Stack spacing={2}>
      <SectionCard title={t('marketing.websiteExperience.about')}>
        <Stack spacing={2}>
          {campaign.description && <Typography variant="body2">{campaign.description}</Typography>}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, 1fr)', xl: 'repeat(4, 1fr)' } }} data-testid="campaign-facts">
            {facts.map(([label, value]) => (
              <InfoRow key={label} label={label} value={value} />
            ))}
          </Box>
          {liveDiffers && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('marketing.websiteCampaigns.liveDates', {
                vars: { from: when(campaign.live_starts_at, EM_DASH), to: when(campaign.live_ends_at, t('marketing.websiteCampaigns.form.runsOn')) },
              })}
            </Typography>
          )}
        </Stack>
      </SectionCard>
      <ComponentsCard components={campaign.components} />
      <VariantsCard campaign={campaign} canPick={canPick} busy={busy} change={change} />
    </Stack>
  );
}
