import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';
import { CRM_CALL_PROVIDER_LABEL_KEYS } from '@duncit/utils';

import { ListRow } from '@/components/mobile/ListRow';
import { ToneChip } from '@/components/ToneChip';
import type { CallProviderSetup } from '@/features/calls/callLine';
import { CARRIER_COPY } from '@/features/twilio/twilioConfig';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { TwilioSetupNotice } from '@/screens/call/TwilioSetupNotice';

export function Row({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <XStack justifyContent="space-between" gap="$3">
      <Text color="$muted">{label}</Text>
      <Text fontWeight="600" flexShrink={1} textAlign="right">
        {value}
      </Text>
    </XStack>
  );
}

interface Props {
  carrier: CallProviderSetup;
  /** The carrier calls go through when none is picked. */
  isDefault: boolean;
  canConfigure: boolean;
}

/**
 * One carrier of the call line (Twilio or Vobiz): whether it is set up, its
 * caller-ID number, whether its calls are recorded and transcribed, and — for
 * someone allowed to — its own settings.
 */
export function CarrierLine({ carrier, isDefault, canConfigure }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { provider } = carrier;
  const edit = () =>
    provider === 'TWILIO'
      ? navigation.navigate('TwilioSetup')
      : navigation.navigate('TwilioSetup', { provider });
  return (
    <YStack gap="$2" testID={`call-line-${provider}`}>
      <XStack gap="$2" alignItems="center" flexWrap="wrap">
        <Text fontWeight="700">{t(CRM_CALL_PROVIDER_LABEL_KEYS[provider])}</Text>
        {isDefault ? <ToneChip label={t('crmApp.settings.defaultCarrier')} tone="info" /> : null}
      </XStack>
      {carrier.configured ? null : (
        <TwilioSetupNotice
          missing={carrier.missing}
          canConfigure={canConfigure}
          provider={provider}
        />
      )}
      <Row
        label={t('crm.call.fromLabel')}
        value={carrier.from_number || t('crm.call.noNumberConfigured')}
      />
      <XStack gap="$2" flexWrap="wrap">
        {carrier.recording_enabled ? (
          <ToneChip label={t('crm.call.recordingOn')} tone="error" />
        ) : null}
        {carrier.live_transcription ? (
          <ToneChip label={t('crm.call.transcriptionOn')} tone="info" />
        ) : null}
      </XStack>
      {canConfigure ? (
        <ListRow
          icon="settings-phone"
          title={t(CARRIER_COPY[provider].editSettings)}
          onPress={edit}
          testID={provider === 'TWILIO' ? 'settings-twilio' : `settings-carrier-${provider}`}
        />
      ) : null}
    </YStack>
  );
}
