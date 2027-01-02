import { Box, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import HealthAndSafetyIcon from '@mui/icons-material/HealthAndSafety';
import type { HealthScore } from '../../components/health/queries';
import { useTranslation } from '../../i18n/useTranslation';
import SettingsRow from './SettingsRow';

const BANDS = {
  GREEN: { key: 'mweb.account.healthGood', tone: 'success' },
  YELLOW: { key: 'mweb.account.healthFair', tone: 'warning' },
  RED: { key: 'mweb.account.healthAttention', tone: 'error' },
} as const;

interface Props {
  health: HealthScore;
  onOpen: () => void;
}

/**
 * Account health as one row with its band; the score and its make-up are on the
 * screen it opens. Native twin: components/account/AccountHealthCard.
 */
export default function AccountHealthSummary({ health, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const band = BANDS[health.band as keyof typeof BANDS];

  return (
    <SettingsRow
      testId="account-health"
      icon={<HealthAndSafetyIcon />}
      title={t('mweb.common.accountHealth')}
      onClick={onOpen}
      right={
        band ? (
          <Box sx={(theme) => ({ px: 1.5, py: 0.5, borderRadius: 999, bgcolor: alpha(theme.palette[band.tone].main, 0.12) })}>
            <Typography data-testid="account-health-band" sx={{ fontSize: 12, fontWeight: 700, color: `${band.tone}.main` }}>
              {t(band.key)}
            </Typography>
          </Box>
        ) : null
      }
    />
  );
}
