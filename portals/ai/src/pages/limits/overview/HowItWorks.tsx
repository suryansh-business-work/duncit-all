import { Stack, Typography } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { aiLimitUsd } from '@duncit/utils';
import type { LimitsOverview } from '../queries';

/** The rules in five plain sentences, with the figures in force. */
export default function HowItWorks({ overview }: Readonly<{ overview: LimitsOverview }>) {
  const { t } = useTranslation();
  const rules = [
    t('ai.limits.how.person', { vars: { limit: aiLimitUsd(overview.settings.default_user_usd) } }),
    t('ai.limits.how.channel'),
    t('ai.limits.how.stop'),
    t('ai.limits.how.exempt'),
    t('ai.limits.how.subscription'),
  ];
  return (
    <SectionCard title={t('ai.limits.how.title')}>
      <Stack component="ol" spacing={0.75} sx={{ m: 0, pl: 2.5 }}>
        {rules.map((rule) => (
          <Typography component="li" variant="body2" key={rule}>
            {rule}
          </Typography>
        ))}
      </Stack>
    </SectionCard>
  );
}
