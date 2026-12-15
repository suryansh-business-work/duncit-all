import { useId } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { StatusChip } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { TEST_TELEPHONY_APP } from '../queries';

interface Props {
  app: { id: string; name: string };
  onClose: () => void;
}

const OK_COLORS = { ok: 'success', failed: 'error' } as const;

/** Checks each URL of one application is reachable and refuses unsigned callers. No call is placed. */
export default function TestDialog({ app, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const { data, loading, error } = useQuery(TEST_TELEPHONY_APP, { variables: { id: app.id }, fetchPolicy: 'network-only' });
  const result = data?.testTelephonyApp;

  return (
    <Dialog open onClose={onClose} aria-labelledby={titleId} fullWidth maxWidth="sm">
      <DialogTitle id={titleId}>{t('tech.environment.vobiz.testDialog.title', { vars: { name: app.name } })}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          {loading ? <LinearProgress aria-label={t('tech.environment.vobiz.testDialog.running')} /> : null}
          {error ? <Alert severity="error">{parseApiError(error)}</Alert> : null}
          {result ? (
            <>
              <Alert severity={result.ok ? 'success' : 'error'}>{result.ok ? t('tech.environment.vobiz.testDialog.passed') : t('tech.environment.vobiz.testDialog.failed')}</Alert>
              <Stack component="ul" spacing={1.25} sx={{ listStyle: 'none', p: 0, m: 0 }}>
                {result.checks.map((check) => (
                  <Stack component="li" key={check.name} spacing={0.25} data-testid={`vobiz-check-${check.name}`}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Typography variant="subtitle2">{check.name}</Typography>
                      <StatusChip
                        status={check.ok ? 'ok' : 'failed'}
                        colorMap={OK_COLORS}
                        label={check.ok ? t('tech.environment.vobiz.testDialog.ok') : t('tech.environment.vobiz.testDialog.notOk')}
                      />
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        {check.status == null ? t('tech.environment.vobiz.testDialog.noStatus') : t('tech.environment.vobiz.testDialog.status', { vars: { status: check.status } })}
                      </Typography>
                    </Stack>
                    <Typography variant="body2">{check.message}</Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary', wordBreak: 'break-all' }}>
                      {check.url}
                    </Typography>
                  </Stack>
                ))}
              </Stack>
            </>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.close')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
