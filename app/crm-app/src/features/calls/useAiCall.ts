import { useCallback, useState } from 'react';
import { crmIsTerminalCallStatus, crmToCallStatus, type CrmCallStatus } from '@duncit/utils';

import type { AiCallValues } from '@/forms/ai-call';
import { CrmAppReconcileCallDocument, CrmAppStartAiCallDocument } from '@/graphql/call';
import { usePoll } from '@/hooks/usePoll';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';
import type { CallLead } from './callLine';

/** How often an AI call's status is re-read from Twilio (the portal's own fallback interval). */
export const AI_CALL_POLL_MS = 4000;

const NOT_CONFIGURED = 'TWILIO_NOT_CONFIGURED';

/**
 * One AI Call: the server calls the contact and a Servam agent talks to them
 * from the picked Static Content. The status is Twilio's own, re-read until the
 * call is over.
 */
export function useAiCall(lead: CallLead, fallbackError: string) {
  const [logId, setLogId] = useState<string | null>(null);
  const [status, setStatus] = useState<CrmCallStatus | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const ended = status !== null && crmIsTerminalCallStatus(status);

  const check = useCallback(async () => {
    if (!logId) return;
    const { reconcileCrmCall } = await gqlRequest(CrmAppReconcileCallDocument, { log_id: logId });
    const next = crmToCallStatus(reconcileCrmCall.status);
    if (next) setStatus(next);
  }, [logId]);
  usePoll(check, AI_CALL_POLL_MS, logId !== null && !ended, 'crm-app/useAiCall');

  const start = async ({ prompt_id, voice }: AiCallValues) => {
    setStarting(true);
    setError(null);
    setNotConfigured(false);
    try {
      const { startCrmAiCall: placed } = await gqlRequest(CrmAppStartAiCallDocument, {
        entity_type: lead.kind,
        id: lead.leadId,
        contact_number: lead.to,
        prompt_id,
        voice: voice || null,
        contact_name: lead.contactName ?? null,
      });
      if (placed.ok && placed.log_id) {
        setLogId(placed.log_id);
        setStatus('INITIATED');
        return;
      }
      setNotConfigured(placed.code === NOT_CONFIGURED);
      setError(placed.message || fallbackError);
    } catch (err) {
      setError(errorMessage(err, fallbackError));
    } finally {
      setStarting(false);
    }
  };

  return { placed: logId !== null, status, ended, starting, error, notConfigured, start };
}

export type AiCall = ReturnType<typeof useAiCall>;
