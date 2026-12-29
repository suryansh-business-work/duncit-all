import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Paper, Stack, TextField, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CallIcon from '@mui/icons-material/Call';
import PhoneCallbackIcon from '@mui/icons-material/PhoneCallback';
import { DuncitButton } from '@duncit/buttons';
import type { SupportPodOption } from './queries';
import { SUPPORT_CALL_TARGET, REQUEST_CALLBACK, MY_CALLBACK_REQUESTS } from './queries';
import CallbackHistory from './CallbackHistory';
import AddContactPrompt from '../../components/AddContactPrompt';
import { useUserInfo } from '../../user-info/useUserInfo';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';

const CARD_SX = { ...SURFACE_SX, p: 2 } as const;
const CARD_TITLE_SX = { fontSize: '1rem', fontWeight: 600 } as const;

interface Props {
  selected: SupportPodOption | null;
}

export default function CallbackContent({ selected }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data } = useQuery<any>(SUPPORT_CALL_TARGET, { fetchPolicy: 'cache-first' });
  const target = data?.bouncerSupportTarget;
  // The team rings the profile phone, else the WhatsApp number.
  const { me } = useUserInfo();
  const needsNumber = Boolean(me) && !me?.phone_number && !me?.whatsapp_number;

  const [reason, setReason] = useState('');
  const [requested, setRequested] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestCallback, { loading }] = useMutation<any>(REQUEST_CALLBACK, {
    refetchQueries: [{ query: MY_CALLBACK_REQUESTS }],
  });

  // Only an available target with a number can be dialled; the button is
  // disabled otherwise, so the handler never runs without one.
  const dialPhone = target?.available ? target.phone : null;

  const handleCallNow = () => {
    globalThis.window.location.href = `tel:${dialPhone}`;
  };

  const handleRequest = async () => {
    setError(null);
    try {
      await requestCallback({
        variables: {
          input: { pod_id: selected?.podDocId ?? null, reason: reason.trim() || null },
        },
      });
      setReason('');
      setRequested(true);
    } catch (e: any) {
      setError(e.message || 'Could not request callback.');
    }
  };

  return (
    <Stack data-testid="callback-content" spacing={2}>
      <Paper sx={CARD_SX}>
        <Stack spacing={1.25}>
          <Typography sx={CARD_TITLE_SX}>Call support now</Typography>
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            {dialPhone
              ? `Dial ${dialPhone}. We will answer in seconds.`
              : 'Support phone is not configured yet — please request a callback below.'}
          </Typography>
          <DuncitButton
            data-testid="callback-call-now"
            variant="contained"
            color="primary"
            size="large"
            startIcon={<CallIcon />}
            disabled={!dialPhone}
            onClick={handleCallNow}
          >
            Call Now
          </DuncitButton>
        </Stack>
      </Paper>

      <Paper sx={CARD_SX}>
        <Stack spacing={1.5}>
          <Typography sx={CARD_TITLE_SX}>Request a callback</Typography>
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            We will call you back on your registered phone number.
          </Typography>
          <Stack spacing={0.75}>
            <TextField
              label="What's it about? (optional)"
              data-testid="callback-reason-field"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              size="small"
              multiline
              minRows={2}
              slotProps={{
                htmlInput: { maxLength: 500, 'data-testid': 'callback-reason' }
              }}
            />
            {/* The typed reason is screened by AI Monitoring on submit. */}
            <Stack
              data-testid="callback-reason-ai-monitoring"
              direction="row"
              spacing={0.5}
              sx={{ alignItems: 'center', color: 'text.secondary' }}
            >
              <AutoAwesomeIcon sx={{ fontSize: 14 }} />
              <Typography variant="caption">{t('mweb.callback.aiMonitoring')}</Typography>
            </Stack>
          </Stack>
          {error && (
            <Alert data-testid="callback-error" severity="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          )}
          {requested && !error && (
            <Alert data-testid="callback-success" severity="success" onClose={() => setRequested(false)}>
              Callback requested. We will reach you shortly.
            </Alert>
          )}
          {needsNumber ? (
            <AddContactPrompt channel="PHONE" testId="callback-add-number" label={t('mweb.contactChange.addPhone')} />
          ) : (
            <DuncitButton
              data-testid="callback-request"
              variant="outlined"
              size="large"
              startIcon={<PhoneCallbackIcon />}
              disabled={loading}
              onClick={handleRequest}
            >
              {loading ? 'Requesting…' : 'Request callback'}
            </DuncitButton>
          )}
        </Stack>
      </Paper>

      <CallbackHistory />
    </Stack>
  );
}
