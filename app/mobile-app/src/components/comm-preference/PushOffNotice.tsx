import { useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { pushAllowed } from '@/services/notifications.service';
import { syncExpoPushToken } from '@/services/push-registration';
import { fireAndForget } from '@/utils/fire-and-forget';

/** Says when the phone itself blocks notifications, and leads to the one place that can change it. The app asks only once. */
export function PushOffNotice() {
  const { t } = useTranslation();
  const [off, setOff] = useState(false);

  useEffect(() => {
    let active = true;
    const check = async () => {
      const allowed = await pushAllowed();
      if (active) setOff(!allowed);
      return allowed;
    };
    fireAndForget(check());
    // Back from the settings screen: what they changed there counts at once.
    const back = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      fireAndForget(check().then((allowed) => (allowed ? syncExpoPushToken() : undefined)));
    });
    return () => {
      active = false;
      back.remove();
    };
  }, []);

  if (!off) return null;
  return (
    <YStack testID="push-off-notice" gap="$2" paddingHorizontal={8}>
      <Text fontSize={14} color="$muted">
        {t('privacy.marketing.phoneOff')}
      </Text>
      <DuncitButton
        testID="push-off-open-settings"
        variant="outline"
        label={t('privacy.marketing.openSettings')}
        onPress={() => fireAndForget(Linking.openSettings())}
      />
    </YStack>
  );
}
