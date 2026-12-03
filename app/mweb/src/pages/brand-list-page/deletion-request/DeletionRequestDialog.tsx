import { useState, type ReactNode } from 'react';
import { Alert, CircularProgress, Dialog, DialogContent, DialogTitle, IconButton, Stack } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { deletionDefaults, type DeletionRequestValues } from '@duncit/forms/schemas';
import { useTranslation } from '../../../i18n/useTranslation';
import DeletionImpact from './DeletionImpact';
import { DeletionRequestForm } from './deletion-request-form';
import { useCatalogDeletionRequest, type BrandDeletionTarget } from './useCatalogDeletionRequest';

interface Props {
  target: BrandDeletionTarget;
  onClose: () => void;
  onDone: (text: string) => void;
}

/** Delete a live brand: the impact, then the request. Native twin: DeletionRequestSheet. */
export default function DeletionRequestDialog({ target, onClose, onDone }: Readonly<Props>) {
  const { t } = useTranslation();
  const request = useCatalogDeletionRequest(target);
  const [apiError, setApiError] = useState<string | null>(null);

  const submit = (values: DeletionRequestValues) => {
    setApiError(null);
    const send = request.submit(values).then((refusal) => {
      if (refusal) {
        setApiError(refusal);
        return;
      }
      onDone(t('partners.deletionRequest.submitted', { vars: { name: target.name } }));
      onClose();
    });
    fireAndForget(send, logs.mWeb, 'BrandListPage', 'DeletionRequestDialog');
  };

  let body: ReactNode;
  if (request.preview) {
    const { preview } = request;
    body = (
      <Stack spacing={2.25}>
        <DeletionImpact preview={preview} />
        <DeletionRequestForm
          earliest={preview.window.earliest}
          latest={preview.window.latest}
          defaultValues={deletionDefaults(preview.window)}
          busy={request.busy}
          apiError={apiError}
          onSubmit={submit}
          onCancel={onClose}
        />
      </Stack>
    );
  } else if (request.previewError) {
    body = (
      <Stack spacing={1.5} data-testid="deletion-preview-error">
        <Alert severity="error">{request.previewError}</Alert>
        <Stack direction="row" sx={{ gap: 1.5, justifyContent: 'flex-end' }}>
          <DuncitButton variant="outlined" size="small" onClick={onClose}>{t('shell.common.cancel')}</DuncitButton>
          <DuncitButton variant="contained" size="small" onClick={request.retry} data-testid="deletion-preview-retry">
            {t('shell.common.retry')}
          </DuncitButton>
        </Stack>
      </Stack>
    );
  } else {
    body = (
      <Stack sx={{ alignItems: 'center', py: 3 }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} data-testid="deletion-preview-loading" />
      </Stack>
    );
  }

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={request.busy ? undefined : onClose} aria-labelledby="deletion-request-title" data-testid="deletion-request-dialog">
      <DialogTitle id="deletion-request-title" sx={{ fontWeight: 700, pr: 6 }}>
        {t('partners.deletionRequest.title', { vars: { name: target.name } })}
        <IconButton aria-label={t('shell.common.close')} onClick={onClose} disabled={request.busy} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseRoundedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>{body}</DialogContent>
    </Dialog>
  );
}
