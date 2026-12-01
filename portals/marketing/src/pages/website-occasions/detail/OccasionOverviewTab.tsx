import { useQuery } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import type { WebsiteOccasion } from '@duncit/gql-types';
import { EM_DASH } from '@duncit/table';
import { InfoRow, SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { siteNames } from '../../website-experience/copy/words';
import ComponentsCard from '../../website-experience/detail/ComponentsCard';
import { RECURRENCE_LABEL } from '../copy';
import { WEBSITE_OCCASION_TYPES, type OccasionTypesData } from '../queries';

/** What the occasion is, when it shows, and what it puts on the websites. */
export default function OccasionOverviewTab({ occasion }: Readonly<{ occasion: WebsiteOccasion }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { data } = useQuery<OccasionTypesData>(WEBSITE_OCCASION_TYPES);
  const { occasion_type, current_window, windows } = occasion;
  const type = data?.websiteOccasionTypes.find(({ key }) => key === occasion_type)?.name ?? occasion_type;
  const range = ({ starts_at, ends_at }: { starts_at: string; ends_at: string }) => t('marketing.websiteExperience.range', { vars: { from: formatDateTime(starts_at), to: formatDateTime(ends_at) } });
  const facts: [string, string][] = [
    [t('marketing.websiteExperience.websites'), siteNames(t, occasion.sites) || EM_DASH],
    [t('marketing.websiteOccasions.form.type'), type],
    [t('marketing.websiteOccasions.recurrence.label'), t(RECURRENCE_LABEL[occasion.recurrence])],
    [t('marketing.websiteOccasions.currentWindow'), current_window ? range(current_window) : EM_DASH],
    [t('marketing.websiteExperience.timezone'), occasion.timezone],
    [t('marketing.websiteExperience.priority'), String(occasion.priority)],
    [t('marketing.websiteExperience.pages'), occasion.pages.join(', ') || t('marketing.websiteExperience.everyPage')],
    [t('marketing.websiteExperience.excludePages'), occasion.exclude_pages.join(', ') || EM_DASH],
    [t('marketing.websiteExperience.version.number'), String(occasion.version)],
    [t('marketing.websiteExperience.version.live'), occasion.live_version ? String(occasion.live_version) : EM_DASH],
    [t('marketing.websiteExperience.publishedAt'), occasion.published_at ? formatDateTime(occasion.published_at) : EM_DASH],
    [t('marketing.websiteExperience.updated'), formatDateTime(occasion.updated_at)],
  ];

  return (
    <Stack spacing={2}>
      <SectionCard title={t('marketing.websiteExperience.about')}>
        <Stack spacing={2}>
          {occasion.description && <Typography variant="body2">{occasion.description}</Typography>}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, 1fr)', xl: 'repeat(4, 1fr)' } }} data-testid="occasion-facts">
            {facts.map(([label, value]) => (
              <InfoRow key={label} label={label} value={value} />
            ))}
          </Box>
          {occasion.recurrence === 'CUSTOM' && (
            <Box>
              <Typography variant="subtitle2">{t('marketing.websiteOccasions.form.windows')}</Typography>
              <Stack component="ul" spacing={0.25} sx={{ m: 0, pl: 2.5 }}>
                {windows.map((window) => (
                  <Typography key={window.starts_at} component="li" variant="body2">
                    {range(window)}
                  </Typography>
                ))}
              </Stack>
            </Box>
          )}
        </Stack>
      </SectionCard>
      <ComponentsCard components={occasion.components} />
    </Stack>
  );
}
