import { useState } from 'react';
import { Dialog, DialogContent, DialogTitle, IconButton } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { fireAndForget, logs } from '@duncit/logs';
import { connectionToValues, integrationTitle, type ConnectionFormValues, type IntegrationProvider } from '@duncit/forms/schemas';
import { useTranslation } from '../../i18n/useTranslation';
import { ConnectionForm } from './connection-form';
import type { PartnerIntegration } from './queries';

interface Props {
  provider: IntegrationProvider;
  connection: PartnerIntegration | null;
  saving: boolean;
  /** Answers the refusal to show, or null once saved. */
  onSave: (values: ConnectionFormValues) => Promise<string | null>;
  onClose: () => void;
}

/** Add or edit one connection; a refusal stays in the form. Native twin: ConnectionSheet. */
export default function ConnectionDialog({ provider, connection, saving, onSave, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [apiError, setApiError] = useState<string | null>(null);
  const providerName = integrationTitle(t, provider);

  const submit = (values: ConnectionFormValues) => {
    setApiError(null);
    const send = onSave(values).then((refusal) => {
      if (refusal) setApiError(refusal);
      else onClose();
    });
    fireAndForget(send, logs.mWeb, 'BrandIntegrationsPage', 'ConnectionDialog');
  };

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={saving ? undefined : onClose} aria-labelledby="connection-dialog-title" data-testid="connection-dialog">
      <DialogTitle id="connection-dialog-title" sx={{ fontWeight: 700, pr: 6 }}>
        {t(connection ? 'partners.integrations.editTitle' : 'partners.integrations.addTitle', { vars: { provider: providerName } })}
        <IconButton aria-label={t('shell.common.close')} onClick={onClose} disabled={saving} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseRoundedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <ConnectionForm
          provider={provider}
          defaultValues={connectionToValues(connection)}
          hasSecret={connection?.status.has_secret === true}
          hasSandboxSecret={connection?.status.has_sandbox_secret === true}
          busy={saving}
          apiError={apiError}
          onSave={submit}
          onCancel={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}
