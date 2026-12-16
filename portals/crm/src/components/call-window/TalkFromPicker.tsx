import { useState } from 'react';
import { Box, Chip, CircularProgress, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import HeadsetMicIcon from '@mui/icons-material/HeadsetMic';
import PhoneAndroidIcon from '@mui/icons-material/PhoneAndroid';
import { DevicePicker, useTranslation } from '@duncit/shell';
import { isCrmTalkFrom, type CrmCallProvider, type CrmVoipState } from '@duncit/utils';
import { useAudioDevices } from '../../hooks/useAudioDevices';
import type { VobizPhone } from '../../hooks/useVobizPhone';
import VoipErrorAlert from './VoipErrorAlert';
import type { CallSession } from './useCallSession';

const STATUS_KEYS: Readonly<Record<CrmVoipState, string>> = {
  off: 'crm.call.voip.statusOff',
  registering: 'crm.call.voip.statusRegistering',
  ready: 'crm.call.voip.statusReady',
  calling: 'crm.call.voip.statusReady',
  connected: 'crm.call.voip.statusReady',
  error: 'crm.call.voip.statusOff',
};

/** The browser's microphone and speaker, once it is signed in to calling. */
function AudioDevicePickers({ phone }: Readonly<{ phone: VobizPhone }>) {
  const { t } = useTranslation();
  const { mics, speakers } = useAudioDevices(true);
  const [micId, setMicId] = useState('');
  const [speakerId, setSpeakerId] = useState('');
  const pickMic = (id: string) => {
    setMicId(id);
    phone.setMic(id);
  };
  const pickSpeaker = (id: string) => {
    setSpeakerId(id);
    phone.setSpeaker(id);
  };

  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
      <DevicePicker label={t('crm.call.voip.micLabel')} devices={mics} value={micId} onChange={pickMic} />
      <DevicePicker label={t('crm.call.voip.speakerLabel')} devices={speakers} value={speakerId} onChange={pickSpeaker} />
    </Stack>
  );
}

/**
 * "Talk from: This browser / My phone" on a Vobiz call, the browser first.
 * With the browser picked: whether it is signed in to calling, why not (with
 * Try again and the "My phone" fallback), and the microphone and speaker.
 */
export default function TalkFromPicker({ session, provider }: Readonly<{ session: CallSession; provider: CrmCallProvider | null }>) {
  const { t } = useTranslation();
  const phone = session.phone;
  if (!session.canTalkInApp || provider !== 'VOBIZ') return null;
  const talkFrom = session.talkFromFor(provider);
  const switchToPhone = () => session.setTalkFrom('PHONE');

  return (
    <Stack spacing={1.5} data-testid="talk-from">
      <Box>
        <Typography id="talk-from-label" variant="caption" component="div" sx={{ color: 'text.secondary', fontWeight: 700, mb: 0.5 }}>
          {t('crm.call.talkFromLabel')}
        </Typography>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={talkFrom}
          disabled={session.starting}
          aria-labelledby="talk-from-label"
          onChange={(_event, value: unknown) => {
            if (isCrmTalkFrom(value)) session.setTalkFrom(value);
          }}
        >
          <ToggleButton value="IN_APP">
            <HeadsetMicIcon fontSize="small" sx={{ mr: 1 }} />
            {t('crm.call.talkFromBrowser')}
          </ToggleButton>
          <ToggleButton value="PHONE">
            <PhoneAndroidIcon fontSize="small" sx={{ mr: 1 }} />
            {t('crm.call.talkFromPhone')}
          </ToggleButton>
        </ToggleButtonGroup>
      </Box>
      {talkFrom === 'IN_APP' && phone.error && <VoipErrorAlert error={phone.error} onRetry={phone.retry} onUsePhone={switchToPhone} />}
      {talkFrom === 'IN_APP' && !phone.error && (
        <Box role="status">
          <Chip
            size="small"
            color={phone.state === 'ready' ? 'success' : 'default'}
            icon={phone.state === 'registering' ? <CircularProgress size={12} /> : undefined}
            label={t(STATUS_KEYS[phone.state])}
          />
        </Box>
      )}
      {talkFrom === 'IN_APP' && phone.state === 'ready' && <AudioDevicePickers phone={phone} />}
    </Stack>
  );
}
