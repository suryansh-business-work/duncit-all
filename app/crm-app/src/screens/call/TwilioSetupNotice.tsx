import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, YStack } from 'tamagui';
import {
  CRM_CALL_PROVIDER_FIELD_KEYS,
  CRM_CALL_PROVIDER_LABEL_KEYS,
  type CrmCallProvider,
} from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';

interface Props {
  missing: readonly string[];
  canConfigure: boolean;
  /** The carrier that is not set up; Twilio when the server names none (older servers). */
  provider?: CrmCallProvider | null;
}

/**
 * "<Carrier> is not set up", what is missing and — for someone allowed to
 * change it — Configure <Carrier>, which opens that carrier's settings right
 * here in the app (Settings › Twilio or Vobiz); everyone else is told to ask
 * an administrator.
 */
export function TwilioSetupNotice({ missing, canConfigure, provider }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const carrier = provider ?? 'TWILIO';
  const name = t(CRM_CALL_PROVIDER_LABEL_KEYS[carrier]);
  const fieldKeys = CRM_CALL_PROVIDER_FIELD_KEYS[carrier];
  const fields = missing.map((field) => (fieldKeys[field] ? t(fieldKeys[field]) : field));
  const vars = { vars: { provider: name } };
  const configure = () =>
    carrier === 'TWILIO'
      ? navigation.navigate('TwilioSetup')
      : navigation.navigate('TwilioSetup', { provider: carrier });
  return (
    <YStack
      gap="$1"
      padding="$3"
      borderRadius="$3"
      borderWidth={1}
      borderColor="$warning"
      backgroundColor="$warningSoft"
      role="alert"
      testID={carrier === 'TWILIO' ? 'twilio-setup-notice' : `carrier-setup-notice-${carrier}`}
    >
      <Text fontWeight="700">{t('crm.call.notConfiguredTitleProvider', vars)}</Text>
      <Text>{t('crm.call.notConfiguredBodyProvider', vars)}</Text>
      {fields.length > 0 ? (
        <Text>{t('crm.call.missingFields', { vars: { fields: fields.join(', ') } })}</Text>
      ) : null}
      {canConfigure ? (
        <Text
          role="link"
          color="$accentText"
          fontWeight="700"
          onPress={configure}
          testID={carrier === 'TWILIO' ? 'twilio-configure' : `carrier-configure-${carrier}`}
        >
          {t('crm.call.configureProvider', vars)}
        </Text>
      ) : (
        <Text>{t('crm.call.notConfiguredAskAdminProvider', vars)}</Text>
      )}
    </YStack>
  );
}
