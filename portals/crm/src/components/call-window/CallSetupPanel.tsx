import { useQuery } from '@apollo/client/react';
import { Alert, Box, Chip, CircularProgress, Stack, Typography } from '@mui/material';
import PhoneInTalkIcon from '@mui/icons-material/PhoneInTalk';
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord';
import SubtitlesIcon from '@mui/icons-material/Subtitles';
import { DuncitButton } from '@duncit/buttons';
import { crmCanStartCall, crmCanStartInAppCall, crmNotConfiguredProvider, crmPickCallProvider, parseApiError, type CrmCallProvider } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import { fireAndForget, logs } from '@duncit/logs';
import { CRM_CALL_SETUP, type CallSetup } from '../../api/call.gql';
import CallProviderPicker from './CallProviderPicker';
import ProviderSetupNotice from './ProviderSetupNotice';
import TalkFromPicker from './TalkFromPicker';
import type { CallSession } from './useCallSession';

function NumberRow({ label, value, missing }: Readonly<{ label: string; value: string | null | undefined; missing: string }>) {
  return (
    <Box>
      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 700, color: value ? 'text.primary' : 'warning.main' }}>
        {value || missing}
      </Typography>
    </Box>
  );
}

/** True when everything a portal call needs is in place — shared with the CRM app. */
export const canStartCall = crmCanStartCall;

/** The setup as the picked carrier sees it: its own readiness, Call From number, recording and transcript. */
function carrierView(setup: CallSetup | undefined, provider: CrmCallProvider | null): CallSetup | undefined {
  const own = setup?.providers?.find((p) => p.provider === provider);
  if (!setup || !own) return setup;
  return {
    ...setup,
    configured: own.configured,
    from_number: own.from_number,
    recording_enabled: own.recording_enabled,
    live_transcription: own.live_transcription,
  };
}

/** The carrier a "not set up" notice is about, or null when calls can be placed. */
function unconfiguredCarrier(setup: CallSetup | undefined, errorCode: string | null): CrmCallProvider | null {
  const refused = crmNotConfiguredProvider(errorCode);
  if (refused) return refused;
  // Neither carrier set up: the server describes Twilio's entry.
  return setup && !setup.configured ? (setup.provider ?? 'TWILIO') : null;
}

/**
 * Before the call: which carrier it goes through, Call From (or "No Number
 * Configured"), the contact's number and the phone that will ring for the
 * agent, what the call records, and Start Call — which stays disabled until a
 * carrier and both numbers are set.
 */
export default function CallSetupPanel({ session }: Readonly<{ session: CallSession }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ crmCallSetup: CallSetup }>(CRM_CALL_SETUP, { fetchPolicy: 'cache-and-network' });
  const setup = data?.crmCallSetup;
  const provider = crmPickCallProvider(setup, session.provider);
  const view = carrierView(setup, provider);
  const missingCarrier = unconfiguredCarrier(setup, session.errorCode);
  const inApp = session.talkFromFor(provider) === 'IN_APP';
  const callable = inApp ? crmCanStartInAppCall(view, session.lead?.to, session.phone.state) : canStartCall(view, session.lead?.to);
  const ready = callable && !session.starting;

  if (loading && !setup) {
    return (
      <Box sx={{ py: 4, textAlign: 'center' }}>
        <CircularProgress size={24} aria-label={t('crm.call.statusConnecting')} />
      </Box>
    );
  }

  return (
    <Stack spacing={2}>
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {missingCarrier && <ProviderSetupNotice provider={missingCarrier} />}
      {session.error && !missingCarrier && <Alert severity="error">{session.error}</Alert>}
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t(inApp ? 'crm.call.introInApp' : 'crm.call.introCarrier')}
      </Typography>
      <CallProviderPicker setup={setup} value={provider} onChange={session.setProvider} disabled={session.starting} />
      <TalkFromPicker session={session} provider={provider} />
      <Stack spacing={1}>
        <NumberRow label={t('crm.call.fromLabel')} value={view?.from_number} missing={t('crm.call.noNumberConfigured')} />
        <NumberRow label={t('crm.call.toLabel')} value={session.lead?.to} missing={t('crm.call.noNumberConfigured')} />
        {!inApp && <NumberRow label={t('crm.call.agentLabel')} value={setup?.agent_number} missing={t('crm.call.noAgentNumber')} />}
      </Stack>
      {(view?.recording_enabled || view?.live_transcription) && (
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {view.recording_enabled && <Chip size="small" icon={<FiberManualRecordIcon />} label={t('crm.call.recordingOn')} />}
            {view.live_transcription && <Chip size="small" icon={<SubtitlesIcon />} label={t('crm.call.transcriptionOn')} />}
          </Stack>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('crm.call.consentNote')}
          </Typography>
        </Stack>
      )}
      <Box>
        <DuncitButton variant="contained" startIcon={<PhoneInTalkIcon />} onClick={() => fireAndForget(session.start(provider), logs.portal.crm, 'CallSetupPanel', 'start')}
          disabled={!ready}
        >
          {session.starting ? t('crm.call.starting') : t('crm.call.startCall')}
        </DuncitButton>
      </Box>
    </Stack>
  );
}
