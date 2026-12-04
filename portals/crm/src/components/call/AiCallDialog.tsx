import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import { DuncitButton } from '@duncit/buttons';
import {
  CRM_CALL_PROMPTS,
  CRM_CALL_FROM_NUMBER,
  CRM_CALL_SETUP,
  START_CRM_AI_CALL,
  type CallSetup,
  type CrmCallPrompt,
  type CrmAiCallResult,
} from '../../api/call.gql';
import { useCallSocket } from '../../hooks/useCallSocket';
import { useCallReconcile } from '../../hooks/useCallReconcile';
import { isTerminalCallStatus, type CallStatus } from '../../lib/callSocket';
import { crmNotConfiguredProvider, crmPickCallProvider, crmProviderRealtimeAi, crmProviderSetup, parseApiError, type CrmCallProvider } from '@duncit/utils';
import { callStatusView } from './callStatusView';
import CallStage from './CallStage';
import AiCallFields, { type AiCallChoice } from './AiCallFields';
import { useTranslation } from '@duncit/shell';
import type { CallLead } from '../call-window/callSession.types';
import ProviderSetupNotice from '../call-window/ProviderSetupNotice';

export type AiCallLead = CallLead;

interface Props {
  open: boolean;
  lead: AiCallLead | null;
  onClose: () => void;
}

const EMPTY_CHOICE: AiCallChoice = { promptId: '', provider: null, voice: '', aiModel: '' };

/**
 * "AI Call" — the agent picks a Static Content prompt (and, optionally, the
 * carrier, voice and AI model); the server places an AI call to the customer:
 * real time through Vobiz, turn by turn through Twilio. Live call status
 * streams back over the socket so the dialog reflects RINGING → IN_PROGRESS →
 * call over in real time.
 */
export default function AiCallDialog({ open, lead, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [choice, setChoice] = useState<AiCallChoice>(EMPTY_CHOICE);
  const [logId, setLogId] = useState<string | null>(null);
  const [status, setStatus] = useState<CallStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState<CrmCallProvider | null>(null);

  const { data, loading } = useQuery<{ crmCallPrompts: CrmCallPrompt[] }>(CRM_CALL_PROMPTS, {
    variables: { filter: { is_active: true } },
    skip: !open,
    fetchPolicy: 'cache-and-network',
  });
  const prompts = data?.crmCallPrompts ?? [];
  const { data: fromData } = useQuery<{ crmCallFromNumber: string | null }>(CRM_CALL_FROM_NUMBER, {
    skip: !open,
    fetchPolicy: 'cache-first',
  });
  const { data: setupData } = useQuery<{ crmCallSetup: CallSetup }>(CRM_CALL_SETUP, { skip: !open, fetchPolicy: 'cache-and-network' });
  const setup = setupData?.crmCallSetup;
  const provider = crmPickCallProvider(setup, choice.provider);
  const realtime = crmProviderRealtimeAi(setup, provider);
  const fromNumber = crmProviderSetup(setup, provider)?.from_number ?? fromData?.crmCallFromNumber ?? '';

  const [start, { loading: starting }] = useMutation<{ startCrmAiCall: CrmAiCallResult }>(START_CRM_AI_CALL);

  useCallSocket((payload) => {
    if (logId && payload.log_id === logId) setStatus(payload.status);
  });
  useCallReconcile(status && isTerminalCallStatus(status) ? null : logId, setStatus);

  const reset = () => {
    setChoice(EMPTY_CHOICE);
    setLogId(null);
    setStatus(null);
    setError(null);
    setNotConfigured(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const placeCall = async () => {
    if (!lead || !choice.promptId) return;
    setError(null);
    try {
      const res = await start({
        variables: {
          entity_type: lead.entityType,
          id: lead.entityId,
          contact_number: lead.to,
          prompt_id: choice.promptId,
          voice: choice.voice || null,
          contact_name: lead.contactName ?? null,
          // Omitted = the server's default carrier and model.
          ...(provider ? { provider } : {}),
          ...(choice.aiModel ? { ai_model: choice.aiModel } : {}),
        },
      });
      const payload = res.data?.startCrmAiCall;
      if (!payload?.ok) {
        setNotConfigured(crmNotConfiguredProvider(payload?.code));
        setError(payload?.message ?? t('crm.call.callFailed'));
        return;
      }
      setLogId(payload.log_id ?? null);
      setStatus('INITIATED');
    } catch (err) {
      setError(parseApiError(err));
    }
  };

  const placed = !!logId;
  const ended = status ? isTerminalCallStatus(status) : false;

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <SmartToyIcon color="primary" />
          <span>{t('crm.aiCall.title', { vars: { name: lead?.displayName ?? '' } })}</span>
        </Stack>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ mt: 0.5 }}>
          {notConfigured ? <ProviderSetupNotice provider={notConfigured} /> : error && <Alert severity="error">{error}</Alert>}
          {placed ? (
            <CallStage
              fromNumber={fromNumber}
              toNumber={lead?.to ?? ''}
              statusLabel={t(callStatusView(status ?? 'INITIATED').labelKey)}
              tone={callStatusView(status ?? 'INITIATED').tone}
              active={!ended}
              ai
            />
          ) : (
            <AiCallFields
              prompts={prompts}
              loadingPrompts={loading}
              setup={setup}
              realtime={realtime}
              value={{ ...choice, provider }}
              onChange={setChoice}
            />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={handleClose}>{ended ? t('shell.common.close') : t('shell.common.cancel')}</DuncitButton>
        {!placed && (
          <DuncitButton variant="contained" onClick={placeCall} disabled={!choice.promptId || starting}>
            {starting ? t('crm.aiCall.placing') : t('crm.aiCall.start')}
          </DuncitButton>
        )}
      </DialogActions>
    </Dialog>
  );
}
