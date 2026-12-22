import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import type { SearchCoverage } from './types';

/** A line in the results area: a hint, a spinner, an empty result, or a failure with a way to retry. */
export function StatusLine({ busy, children }: Readonly<{ busy?: boolean; children: string }>) {
  return (
    <Box role="status" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 3, justifyContent: 'center', color: 'text.secondary' }}>
      {busy && <CircularProgress size={18} aria-hidden />}
      <Typography variant="body2">{children}</Typography>
    </Box>
  );
}

export function ErrorLine({ message, onRetry }: Readonly<{ message: string; onRetry: () => void }>) {
  const { t } = useTranslation();
  return (
    <Alert
      severity="error"
      sx={{ mx: 1.5 }}
      data-testid="global-search-error"
      action={
        <Button color="inherit" size="small" onClick={onRetry}>
          {t('shell.globalSearch.retry')}
        </Button>
      }
    >
      {message}
    </Alert>
  );
}

/** Tells the person when the search could not cover everything, so "no results" is never mistaken for "nothing exists". */
export function CoverageNote({ coverage }: Readonly<{ coverage: SearchCoverage }>) {
  const { t } = useTranslation();
  if (coverage.failed === 0) return null;
  return (
    <Alert severity="warning" sx={{ mx: 1.5, mt: 1 }} data-testid="global-search-partial">
      {t('shell.globalSearch.someFailed', { vars: { count: coverage.failed } })}
    </Alert>
  );
}
