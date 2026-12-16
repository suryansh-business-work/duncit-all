import { Label, XStack, YStack } from 'tamagui';
import type { CrmTalkFrom, CrmVoipState } from '@duncit/utils';

import { SelectChip } from '@/components/mobile/SelectChip';
import { ToneChip } from '@/components/ToneChip';
import { useVoipStore } from '@/features/calls/voip/voipStore';
import { useTranslation } from '@/hooks/useTranslation';
import { VoipErrorAlert } from './VoipErrorAlert';

const STATUS_KEYS: Readonly<Record<CrmVoipState, string>> = {
  off: 'crm.call.voip.statusOff',
  registering: 'crm.call.voip.statusRegistering',
  ready: 'crm.call.voip.statusReady',
  calling: 'crm.call.voip.statusReady',
  connected: 'crm.call.voip.statusReady',
  error: 'crm.call.voip.statusOff',
};

const CHOICES: readonly (readonly [CrmTalkFrom, string])[] = [
  ['IN_APP', 'crmApp.call.talkFromApp'],
  ['PHONE', 'crm.call.talkFromPhone'],
];

interface Props {
  value: CrmTalkFrom;
  onChange: (value: CrmTalkFrom) => void;
  disabled: boolean;
}

/**
 * "Talk from: This app / My phone" on a Vobiz call, the app first (the
 * portal's picker). With the app picked: whether it is signed in to calling,
 * or why not, with Try again and the "My phone" fallback.
 */
export function TalkFromPicker({ value, onChange, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const { state, error, retry } = useVoipStore();
  const label = t('crm.call.talkFromLabel');
  return (
    <YStack gap="$2" testID="talk-from">
      <Label fontWeight="600">{label}</Label>
      <XStack flexWrap="wrap" gap="$2" role="radiogroup" aria-label={label}>
        {CHOICES.map(([choice, key]) => (
          <SelectChip
            key={choice}
            label={t(key)}
            selected={choice === value}
            disabled={disabled}
            onPress={() => onChange(choice)}
            testID={`talk-from-${choice}`}
          />
        ))}
      </XStack>
      {value === 'IN_APP' && error ? (
        <VoipErrorAlert error={error} onRetry={retry} onUsePhone={() => onChange('PHONE')} />
      ) : null}
      {value === 'IN_APP' && !error ? (
        <XStack role="status" testID="voip-status">
          <ToneChip
            label={t(STATUS_KEYS[state])}
            tone={state === 'ready' ? 'success' : 'default'}
          />
        </XStack>
      ) : null}
    </YStack>
  );
}
