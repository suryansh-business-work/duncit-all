import type { ReactNode } from 'react';
import { Alert, Box, LinearProgress, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import type { CampaignChannel } from '../../channels';
import CheckAnswer from './CheckAnswer';
import { problemText } from './check-copy';
import type { AudienceGate } from './useAudienceGate';

interface Props {
  channel: CampaignChannel;
  gate: AudienceGate;
}

/** What the check says now: nothing asked, asking, refused, or answered. */
function Answer({ channel, gate }: Readonly<Props>): ReactNode {
  const { t } = useTranslation();
  if (gate.idle) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('marketing.campaigns.check.idle')}
      </Typography>
    );
  }
  if (gate.loading) {
    return (
      <Stack spacing={1}>
        <Typography variant="body2">{t('marketing.campaigns.check.checking')}</Typography>
        <LinearProgress aria-label={t('marketing.campaigns.check.checking')} />
      </Stack>
    );
  }
  if (!gate.check) return <Alert severity="error">{parseApiError(gate.error, t('marketing.campaigns.check.failed'))}</Alert>;
  return <CheckAnswer channel={channel} check={gate.check} agreed={gate.agreed} onAgree={gate.agree} />;
}

/** Who the picked audience reaches on this channel, asked for before anything is written. */
export default function AudienceCheckPanel({ channel, gate }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const again = !gate.idle && !gate.loading;

  return (
    <SectionCard
      title={t('marketing.campaigns.check.title')}
      subtitle={gate.check ? t('marketing.campaigns.check.checkedAt', { vars: { time: formatDateTime(gate.check.checked_at) } }) : undefined}
      action={
        again && (
          <DuncitButton size="small" startIcon={<RefreshIcon />} onClick={gate.recheck}>
            {t('marketing.campaigns.check.again')}
          </DuncitButton>
        )
      }
    >
      <Stack spacing={1.5}>
        {/* The answer arrives on its own: a screen reader hears it without being moved to it. */}
        <Box role="status" aria-live="polite" data-testid="audience-check">
          <Answer channel={channel} gate={gate} />
        </Box>
        {gate.problem && (
          <Alert severity="error" data-testid="audience-problem">
            {problemText(t, gate.problem)}
          </Alert>
        )}
      </Stack>
    </SectionCard>
  );
}
