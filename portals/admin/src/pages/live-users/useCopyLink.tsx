import { useCallback, useState } from 'react';
import { Alert, Snackbar } from '@mui/material';
import { copyToClipboard } from '@duncit/utils';
import { createLogger, fireAndForget } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';

const LOGGER = createLogger('portal');

/** Copy a link and say whether it landed; the clipboard refuses on insecure origins and unfocused tabs. */
export function useCopyLink() {
  const { t } = useTranslation();
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);

  const copy = useCallback((text: string) => {
    const run = async () => {
      const ok = await copyToClipboard(text);
      if (!ok) LOGGER.warn('live-users', 'copy.refused', {});
      setResult(ok ? 'copied' : 'failed');
    };
    fireAndForget(run(), LOGGER, 'live-users', 'copy');
  }, []);

  const feedback = (
    <Snackbar open={result !== null} autoHideDuration={4000} onClose={() => setResult(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
      <Alert severity={result === 'failed' ? 'error' : 'success'} variant="filled" onClose={() => setResult(null)} data-testid="live-copy-feedback">
        {t(result === 'failed' ? 'admin.liveUsers.actions.copyFailed' : 'admin.liveUsers.actions.copied')}
      </Alert>
    </Snackbar>
  );

  return { copy, feedback };
}
