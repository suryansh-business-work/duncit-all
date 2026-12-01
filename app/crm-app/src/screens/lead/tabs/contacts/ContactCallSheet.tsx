import { useState } from 'react';

import { callLeadContact } from '@/features/calls/callLeadContact';
import type { LeadKind } from '@/features/leads/leadKinds';
import { ContactCallForm, type ContactCallValues } from '@/forms/contact-call';
import { useTranslation } from '@/hooks/useTranslation';
import { errorMessage } from '@/utils/errors';
import { TabSheet } from '../TabSheet';

export interface CallTarget {
  /** Who is called: the contact's name, else the lead's. */
  displayName: string;
  to: string;
}

interface Props {
  kind: LeadKind;
  id: string;
  /** Open while set. */
  target: CallTarget | null;
  onClose: () => void;
  /** The server's answer, to show once the sheet has closed. */
  onResult: (message: string, ok: boolean) => void;
  onCallLine: (to: string) => void;
}

/**
 * Calling a contact from the Contacts tab (the portal's compose window in call
 * mode): the provider and the number to call, or the CRM call line's own screen.
 */
export function ContactCallSheet({
  kind,
  id,
  target,
  onClose,
  onResult,
  onCallLine,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => {
    setError(null);
    onClose();
  };
  const submit = async ({ to, provider_id }: ContactCallValues) => {
    setError(null);
    setBusy(true);
    try {
      const result = await callLeadContact({ kind, id, to, providerId: provider_id });
      onResult(result.message || t('crm.compose.done'), result.ok);
      close();
    } catch (err) {
      setError(errorMessage(err, t('crm.call.callFailed')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <TabSheet
      open={target !== null}
      title={t('crm.call.title', { vars: { name: target?.displayName ?? '' } })}
      busy={busy}
      onClose={close}
      testID="contact-call"
    >
      {target ? (
        <ContactCallForm
          to={target.to}
          error={error}
          onSubmit={submit}
          onCallLine={(to) => {
            close();
            onCallLine(to);
          }}
        />
      ) : null}
    </TabSheet>
  );
}
