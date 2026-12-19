import { useId, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { PREVIEW_TELEPHONY_APP, PUSH_TELEPHONY_APP, TELEPHONY_APPS, type FieldChange, type PushPreview } from '../queries';

interface Props {
  app: { id: string; name: string };
  onClose: () => void;
}

function ChangeList({ changes }: Readonly<{ changes: FieldChange[] }>) {
  const { t } = useTranslation();
  if (changes.length === 0) return <Alert severity="success">{t('tech.environment.vobiz.pushDialog.noChanges')}</Alert>;
  return (
    <Stack component="ul" spacing={1} sx={{ listStyle: 'none', p: 0, m: 0 }} aria-label={t('tech.environment.vobiz.pushDialog.changes')}>
      {changes.map((change) => (
        <Stack component="li" key={change.field} spacing={0.25}>
          <Typography variant="subtitle2">{change.field}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', wordBreak: 'break-all' }}>
            {t('tech.environment.vobiz.pushDialog.current', { vars: { value: change.remote || t('tech.environment.vobiz.pushDialog.empty') } })}
          </Typography>
          <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>
            {t('tech.environment.vobiz.pushDialog.next', { vars: { value: change.local || t('tech.environment.vobiz.pushDialog.empty') } })}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}

function PreviewBody({ preview }: Readonly<{ preview: PushPreview }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5}>
      {preview.production_warning ? <Alert severity="error">{t('tech.environment.vobiz.pushDialog.production')}</Alert> : null}
      {preview.problem ? <Alert severity="error">{t('tech.environment.vobiz.pushDialog.blocked', { vars: { reason: preview.problem } })}</Alert> : null}
      {preview.creates ? <Alert severity="info">{t('tech.environment.vobiz.pushDialog.creates')}</Alert> : null}
      <ChangeList changes={preview.changes} />
    </Stack>
  );
}

/**
 * Push asks first, always: it reads live what would change on Vobiz, shows it
 * field by field and refuses when the server says the push may not go.
 */
export default function PushDialog({ app, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const [pushError, setPushError] = useState('');
  const { data, loading, error } = useQuery(PREVIEW_TELEPHONY_APP, { variables: { id: app.id }, fetchPolicy: 'network-only' });
  const [push, pushState] = useMutation(PUSH_TELEPHONY_APP, { refetchQueries: [TELEPHONY_APPS] });
  const preview = data?.previewTelephonyApp;
  const blocked = !preview || Boolean(preview.problem);

  const confirm = async () => {
    setPushError('');
    try {
      await push({ variables: { id: app.id, confirm: true } });
      notifySuccess(t('tech.environment.vobiz.pushDialog.done', { vars: { name: app.name } }));
      onClose();
    } catch (error_) {
      setPushError(parseApiError(error_));
    }
  };

  return (
    <Dialog open onClose={onClose} aria-labelledby={titleId} fullWidth maxWidth="sm">
      <DialogTitle id={titleId}>{t('tech.environment.vobiz.pushDialog.title', { vars: { name: app.name } })}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          {loading ? <LinearProgress aria-label={t('tech.environment.vobiz.pushDialog.reading')} /> : null}
          {error ? <Alert severity="error">{parseApiError(error)}</Alert> : null}
          {preview ? <PreviewBody preview={preview} /> : null}
          {pushError ? <Alert severity="error">{pushError}</Alert> : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={pushState.loading}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton variant="contained" color={preview?.production_warning ? 'error' : 'primary'} disabled={blocked} loading={pushState.loading} onClick={confirm}>
          {t('tech.environment.vobiz.pushDialog.confirm')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
