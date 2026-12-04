import type { ReactNode } from 'react';
import { Alert, Box, Paper, Stack, Typography, alpha } from '@mui/material';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';

interface ProblemProps {
  title: string;
  message: string;
  /** The mark: a warning by default; a clock for a feature still on its way. */
  icon?: ReactNode;
  /** `info` for something that is not the member's problem to fix (a feature not live yet). */
  tone?: 'warning' | 'info';
  /** Left out when trying again cannot help. */
  onRetry?: () => void;
  testId: string;
}

/**
 * A page-filling problem, as one centred card: a tinted mark, what happened,
 * what to do, and a retry when one can help. Native twin: NearbyProblem.
 */
export function NearbyProblem({ title, message, icon, tone = 'warning', onRetry, testId }: Readonly<ProblemProps>) {
  const { t } = useTranslation();
  return (
    <Stack sx={{ p: 3, alignItems: 'center', justifyContent: 'center', height: '100%' }} data-testid={testId}>
      <Paper
        role="alert"
        variant="outlined"
        sx={{ p: 3, width: '100%', maxWidth: 420, borderRadius: 3, textAlign: 'center' }}
      >
        <Stack spacing={1.5} sx={{ alignItems: 'center' }}>
          <Box
            aria-hidden
            sx={(theme) => ({
              width: 56,
              height: 56,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              color: `${tone}.main`,
              bgcolor: alpha(theme.palette[tone].main, 0.14),
            })}
          >
            {icon ?? <WarningAmberRoundedIcon />}
          </Box>
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
            {title}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {message}
          </Typography>
          {onRetry && (
            <DuncitButton variant="contained" onClick={onRetry} data-testid={`${testId}-retry`}>
              {t('discoverNearby.retry')}
            </DuncitButton>
          )}
        </Stack>
      </Paper>
    </Stack>
  );
}

/** A note floating over the map (city fallback, nothing in range) — the map stays usable under it. */
export function NearbyBanner({ message, testId }: Readonly<{ message: string; testId: string }>) {
  return (
    <Alert
      severity="info"
      variant="filled"
      data-testid={testId}
      sx={(theme) => ({
        position: 'absolute',
        left: theme.spacing(1.5),
        right: theme.spacing(1.5),
        bottom: theme.spacing(1.5),
        zIndex: 3,
        boxShadow: theme.shadows[3],
      })}
    >
      {message}
    </Alert>
  );
}
