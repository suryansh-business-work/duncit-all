import { useCallback, useState, type ReactNode } from 'react';
import { Dialog, DialogTitle } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { ReasonForm } from './reason-form';

export interface ReasonRequest {
  /** Translated title. */
  title: string;
  description?: string;
  confirmLabel?: string;
  /** Runs with the trimmed reason. Resolving false, or rejecting, keeps the dialog open for another try. */
  onReason: (reason: string) => Promise<unknown> | boolean | void;
}

/**
 * A reason, asked in a small dialog before a per-person read or a change the
 * audit log records. `ask` opens it; `dialog` is rendered once by the caller.
 */
export function useReasonPrompt(): { ask: (request: ReasonRequest) => void; dialog: ReactNode } {
  const { t } = useTranslation();
  const [request, setRequest] = useState<ReasonRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = useCallback((next: ReasonRequest) => setRequest(next), []);
  const close = () => {
    if (!busy) setRequest(null);
  };
  const submit = async ({ reason }: { reason: string }) => {
    if (!request) return;
    setBusy(true);
    try {
      const outcome = await request.onReason(reason);
      if (outcome !== false) setRequest(null);
    } catch {
      // The caller reported the failure; the dialog stays so the person can try again.
    } finally {
      setBusy(false);
    }
  };
  const dialog = (
    <Dialog open={request !== null} onClose={close} fullWidth maxWidth="sm" aria-labelledby="clickstream-reason-title">
      {request && (
        <>
          <DialogTitle id="clickstream-reason-title">{request.title}</DialogTitle>
          <ReasonForm
            description={request.description}
            confirmLabel={request.confirmLabel ?? t('analytics.clickstream.action.continue')}
            busy={busy}
            onCancel={close}
            onSubmit={submit}
          />
        </>
      )}
    </Dialog>
  );
  return { ask, dialog };
}
