import { Image } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { StatusBox } from '@/components/settings-editors/StatusBox';
import { LeadAvatar } from '@/components/LeadAvatar';
import { SURFACE } from '@/components/surface';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  user?: {
    user_id: string;
    full_name?: string | null;
    email?: string | null;
    phone?: string | null;
    profile_photo?: string | null;
  } | null;
}

/** The Duncit account that has this WhatsApp number, or a line saying there is none. */
export function DuncitUserCard({ user }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (!user)
    return <StatusBox tone="info" message={t('crmWaGen.duncit.none')} testID="duncit-user-none" />;
  const name = user.full_name || t('crmWaGen.duncit.unnamed');
  const size = MOBILE.avatar;
  return (
    <XStack
      {...SURFACE}
      borderColor="$success"
      gap="$3"
      alignItems="center"
      testID="duncit-user-box"
    >
      {user.profile_photo ? (
        <Image
          source={{ uri: user.profile_photo }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          accessibilityElementsHidden
        />
      ) : (
        <LeadAvatar name={name} size={size} />
      )}
      <YStack flex={1} gap="$0.5">
        <XStack alignItems="center" gap="$1">
          <MaterialIcons name="verified-user" size={MOBILE.iconSm} color={theme.success?.val} />
          <Text flex={1} fontWeight="700">
            {t('crmWaGen.duncit.uses', { vars: { name } })}
          </Text>
        </XStack>
        <Text color="$muted" fontSize="$2">
          {[user.email, user.phone].filter(Boolean).join(' · ') || t('crmWaGen.duncit.noContact')}
        </Text>
      </YStack>
    </XStack>
  );
}
