import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack, useTheme } from 'tamagui';
import { CRM_VOIP_ERROR_KEYS, crmVoipOffersPhone, type CrmVoipError } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';

interface Props {
  error: CrmVoipError;
  /** Sign in to calling again. */
  onRetry: () => void;
  /** Ring the agent's phone instead; offered only when the failure is on the app's side. */
  onUsePhone: () => void;
}

/** Why talking from the app did not work, with Try again and the "My phone" fallback (the portal's alert). */
export function VoipErrorAlert({ error, onRetry, onUsePhone }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const color = theme.accentText?.val;
  return (
    <YStack gap="$2" testID="voip-error">
      <AuthAlert message={t(CRM_VOIP_ERROR_KEYS[error])} testID="voip-error-message" />
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={t('crm.call.voip.retry')}
          onPress={onRetry}
          variant="outline"
          size="sm"
          icon={<MaterialIcons name="replay" size={18} color={color} />}
          testID="voip-retry"
        />
        {crmVoipOffersPhone(error) ? (
          <DuncitButton
            label={t('crm.call.voip.usePhone')}
            onPress={onUsePhone}
            variant="outline"
            size="sm"
            icon={<MaterialIcons name="phone-android" size={18} color={color} />}
            testID="voip-use-phone"
          />
        ) : null}
      </XStack>
    </YStack>
  );
}
