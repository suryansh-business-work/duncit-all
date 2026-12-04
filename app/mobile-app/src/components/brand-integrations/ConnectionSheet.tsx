import { useState } from 'react';
import {
  connectionToValues,
  integrationTitle,
  type ConnectionFormValues,
  type IntegrationProvider,
} from '@duncit/forms/schemas';

import { DuncitDialog } from '@/components/DuncitDialog';
import type { PartnerIntegration } from '@/hooks/useBrandIntegrations';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { ConnectionForm } from './ConnectionForm';

interface Props {
  /** The provider being added or edited. */
  provider: IntegrationProvider;
  /** The connection being edited; null adds a new one. */
  connection: PartnerIntegration | null;
  saving: boolean;
  /** Resolves null once saved, or the server's reason for refusing it. */
  onSave: (values: ConnectionFormValues) => Promise<string | null>;
  onClose: () => void;
}

/**
 * Add or edit one saved connection. The save runs the vendor check, so a key
 * the vendor refuses is still saved — its card says why — and the sheet closes
 * either way; a refusal of the save itself stays in the sheet. Mounted only
 * while open, so each opening starts from the saved values. RN twin of the
 * Partner app's ConnectionDialog.
 */
export function ConnectionSheet({
  provider,
  connection,
  saving,
  onSave,
  onClose,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [apiError, setApiError] = useState<string | null>(null);
  const providerName = integrationTitle(t, provider);

  const submit = (values: ConnectionFormValues) => {
    setApiError(null);
    fireAndForget(
      onSave(values).then((refusal) => {
        if (refusal) setApiError(refusal);
        else onClose();
      }),
    );
  };

  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="connection-sheet"
      title={t(connection ? 'partners.integrations.editTitle' : 'partners.integrations.addTitle', {
        vars: { provider: providerName },
      })}
      closeLabel={t('shell.common.close')}
      dismissOnBackdrop={!saving}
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
    </DuncitDialog>
  );
}
