import { Alert, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { SaveState } from './draft/useTimelineDraft';

const STATE_KEY: Readonly<Record<SaveState, string>> = {
  saved: 'simulatorEditor.save.saved',
  pending: 'simulatorEditor.save.pending',
  saving: 'simulatorEditor.save.saving',
  failed: 'simulatorEditor.save.failed',
  stale: 'simulatorEditor.save.stale',
};

/** Whether the edit is saved. Always on the page, so a screen reader hears it change. */
export function SaveStatus({ state }: Readonly<{ state: SaveState }>) {
  const { t } = useTranslation();
  return (
    <Typography role="status" variant="caption" sx={{ color: state === 'failed' || state === 'stale' ? 'error.main' : 'text.secondary' }} data-testid="simulator-save-state">
      {t(STATE_KEY[state])}
    </Typography>
  );
}

interface ProblemProps {
  state: SaveState;
  onRetry: () => void;
  onReload: () => void;
}

/** What to do about an edit that could not be saved. */
export function SaveProblem({ state, onRetry, onReload }: Readonly<ProblemProps>) {
  const { t } = useTranslation();
  if (state === 'stale') {
    return (
      <Alert severity="warning" action={<DuncitButton size="small" onClick={onReload}>{t('simulatorEditor.save.reload')}</DuncitButton>}>
        {t('simulatorEditor.save.staleBody')}
      </Alert>
    );
  }
  if (state !== 'failed') return null;
  return (
    <Alert severity="error" action={<DuncitButton size="small" onClick={onRetry}>{t('simulatorEditor.save.retry')}</DuncitButton>}>
      {t('simulatorEditor.save.failedBody')}
    </Alert>
  );
}
