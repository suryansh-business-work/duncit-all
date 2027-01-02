import { useState } from 'react';
import { fireAndForget, logs } from '@duncit/logs';
import { connectionToValues, integrationTitle, type ConnectionFormValues, type IntegrationProvider } from '@duncit/forms/schemas';
import ResponsiveDialog from '../../components/ResponsiveDialog';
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
    <ResponsiveDialog
      open
      onClose={saving ? () => undefined : onClose}
      title={t(connection ? 'partners.integrations.editTitle' : 'partners.integrations.addTitle', { vars: { provider: providerName } })}
      testId="connection-dialog"
    >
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
    </ResponsiveDialog>
  );
}
