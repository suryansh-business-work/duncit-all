import { Stack, Typography } from '@mui/material';
import { InfoRow, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useCampaignNumbers } from '../rates';
import type { WhatsappCampaignFailure } from './queries';
import { failureLabel } from './whatsapp-copy';

/** Why messages did not arrive, in plain words with WhatsApp's own under them. Nothing when none failed. */
export default function FailuresCard({ failures }: Readonly<{ failures: readonly WhatsappCampaignFailure[] }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  if (failures.length === 0) return null;
  return (
    <SectionCard title={t('marketing.campaigns.whatsapp.failures.title')} subtitle={t('marketing.campaigns.whatsapp.failures.text')}>
      <Stack spacing={1.5} data-testid="failure-reasons">
        {failures.map((failure) => (
          <Stack key={failure.code || failure.reason} data-testid={`failure-${failure.code || 'other'}`}>
            <InfoRow variant="split" label={failureLabel(t, failure)} value={numbers.count(failure.count)} />
            {failure.code && (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {t('marketing.campaigns.whatsapp.failures.said', { vars: { code: failure.code, reason: failure.reason } })}
              </Typography>
            )}
          </Stack>
        ))}
      </Stack>
    </SectionCard>
  );
}
