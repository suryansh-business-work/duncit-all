import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from 'tamagui';
import { CrmTelephony } from 'crm-telephony';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import type { CallLine } from '@/features/calls/useCallLine';
import { useVoipStore } from '@/features/calls/voip/voipStore';
import { useTranslation } from '@/hooks/useTranslation';
import { VoipErrorAlert } from './VoipErrorAlert';

/**
 * A call talked from the app, on the live call screen: why the app could not
 * dial or lost the line (with Try again and "Talk from my phone instead",
 * which rings the agent's phone for the same contact), and on Android the
 * speaker, on and off.
 */
export function InAppCallExtras({ call }: Readonly<{ call: CallLine }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { error, speaker, retry } = useVoipStore();
  if (!call.inApp) return null;
  const callFromPhone = () =>
    fireAndForget(
      call.start(call.provider, 'PHONE'),
      logs.crmApp,
      'crm-app/InAppCallExtras',
      'usePhone',
    );
  return (
    <>
      {error && !call.live ? (
        <VoipErrorAlert error={error} onRetry={retry} onUsePhone={callFromPhone} />
      ) : null}
      {call.live && CrmTelephony ? (
        <DuncitButton
          label={t('crm.call.voip.speakerLabel')}
          onPress={() => useVoipStore.setState({ speaker: !speaker })}
          variant={speaker ? 'solid' : 'outline'}
          icon={
            <MaterialIcons
              name={speaker ? 'volume-up' : 'volume-down'}
              size={20}
              color={speaker ? theme.onPrimary?.val : theme.accentText?.val}
            />
          }
          fullWidth
          testID="call-speaker"
        />
      ) : null}
    </>
  );
}
