import { useQuery } from '@apollo/client/react';
import { MenuItem, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { CRM_AI_CALL_VOICES, crmAiCallVoiceLabel, crmRealtimeVoiceName } from '@duncit/utils';
import { CRM_AI_CALL_OPTIONS, type AiCallOptions } from '../../api/call.gql';

interface Props {
  /** The call talks in real time (Vobiz): its voices come from the server's voice model. */
  realtime: boolean;
  value: string;
  onChange: (voice: string) => void;
}

interface VoiceOption {
  value: string;
  label: string;
}

/** The voices a real-time call can use, default first; the default is named when the server knows it. */
function useRealtimeVoices(skip: boolean): VoiceOption[] {
  const { t } = useTranslation();
  const { data } = useQuery<{ crmAiCallOptions: AiCallOptions }>(CRM_AI_CALL_OPTIONS, { skip, fetchPolicy: 'cache-first' });
  const options = data?.crmAiCallOptions;
  const defaultName = crmRealtimeVoiceName(options?.default_voice ?? '');
  const defaultLabel = defaultName ? t('crm.aiCall.voiceDefaultNamed', { vars: { name: defaultName } }) : t('crm.aiCall.voiceDefault');
  return [{ value: '', label: defaultLabel }, ...(options?.voices ?? []).map((v) => ({ value: v, label: crmRealtimeVoiceName(v) }))];
}

/** The voice the AI agent speaks in: the real-time model's voices for Vobiz, the turn-based list otherwise. */
export default function AiVoiceSelect({ realtime, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const realtimeVoices = useRealtimeVoices(!realtime);
  const options: VoiceOption[] = realtime ? realtimeVoices : CRM_AI_CALL_VOICES.map((v) => ({ value: v.value, label: crmAiCallVoiceLabel(v, t) }));

  return (
    <TextField
      select
      size="small"
      label={t('crm.components.servamVoice')}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      helperText={t('crm.components.voiceTheAiAgentSpeaksIn')}
      fullWidth
    >
      {options.map((o) => (
        <MenuItem key={o.value || 'default'} value={o.value}>
          {o.label}
        </MenuItem>
      ))}
    </TextField>
  );
}
