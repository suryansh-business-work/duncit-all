import { useCallback, useState } from 'react';
import {
  crmIsTerminalCallStatus,
  crmNotConfiguredProvider,
  crmToCallStatus,
  type CrmCallProvider,
  type CrmCallStatus,
} from '@duncit/utils';

import type { AiCallValues } from '@/forms/ai-call';
import { CrmAppReconcileCallDocument, CrmAppStartAiCallDocument } from '@/graphql/call';
import { usePoll } from '@/hooks/usePoll';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';
import type { CallLead } from './callLine';

/** How often an AI call's status is re-read from the carrier (the portal's own fallback interval). */
export const AI_CALL_POLL_MS = 4000;

/**
 * One AI Call: the server calls the contact through the picked carrier and a
 * Servam agent talks to them from the picked Static Content (in real time
 * through Vobiz, turn by turn through Twilio). The status is the carrier's
 * own, re-read until the call is over.
 */
export function useAiCall(lead: CallLead, fallbackError: string) {
  const [logId, setLogId] = useState<string | null>(null);
  const [status, setStatus] = useState<CrmCallStatus | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The carrier a *_NOT_CONFIGURED refusal named. */
  const [refusedProvider, setRefusedProvider] = useState<CrmCallProvider | null>(null);
  /** The carrier the placed call went through ('' = the server's default). */
  const [provider, setProvider] = useState<CrmCallProvider | ''>('');
  const ended = status !== null && crmIsTerminalCallStatus(status);

  const check = useCallback(async () => {
    if (!logId) return;
    const { reconcileCrmCall } = await gqlRequest(CrmAppReconcileCallDocument, { log_id: logId });
    const next = crmToCallStatus(reconcileCrmCall.status);
    if (next) setStatus(next);
  }, [logId]);
  usePoll(check, AI_CALL_POLL_MS, logId !== null && !ended, 'crm-app/useAiCall');

  const start = async ({ prompt_id, voice, provider: picked, ai_model }: AiCallValues) => {
    setStarting(true);
    setError(null);
    setRefusedProvider(null);
    try {
      const { startCrmAiCall: placed } = await gqlRequest(CrmAppStartAiCallDocument, {
        entity_type: lead.kind,
        id: lead.leadId,
        contact_number: lead.to,
        prompt_id,
        voice: voice || null,
        contact_name: lead.contactName ?? null,
        provider: picked || null,
        ai_model: ai_model || null,
      });
      if (placed.ok && placed.log_id) {
        setProvider(picked);
        setLogId(placed.log_id);
        setStatus('INITIATED');
        return;
      }
      setRefusedProvider(crmNotConfiguredProvider(placed.code));
      setError(placed.message || fallbackError);
    } catch (err) {
      setError(errorMessage(err, fallbackError));
    } finally {
      setStarting(false);
    }
  };

  return {
    placed: logId !== null,
    status,
    ended,
    starting,
    error,
    notConfigured: refusedProvider !== null,
    refusedProvider,
    provider,
    start,
  };
}

export type AiCall = ReturnType<typeof useAiCall>;
