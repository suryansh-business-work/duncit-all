import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { LeadAvatar } from '@/components/LeadAvatar';
import { SURFACE } from '@/components/surface';
import { MOBILE } from '@/constants/design';
import { PROFILE_PHOTO_SIZE } from '@/features/profile/profile.types';
import { useTranslation } from '@/hooks/useTranslation';
import { useAuthStore } from '@/stores/auth.store';

interface Props {
  name: string;
  email?: string | null;
  photo?: string | null;
}

/** Who is signed in (photo, name, e-mail) and the way out, asked about first. */
export function ProfileIdentity({ name, email, photo }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const signOut = useAuthStore((s) => s.signOut);
  const [asking, setAsking] = useState(false);
  return (
    <YStack {...SURFACE} gap="$3" testID="profile-identity">
      <XStack gap="$3" alignItems="center">
        <LeadAvatar name={name} photo={photo} size={PROFILE_PHOTO_SIZE} testID="profile-photo" />
        <YStack flex={1} gap="$0.5">
          <Text fontSize="$6" fontWeight="800" role="heading" numberOfLines={2}>
            {name}
          </Text>
          <Text color="$muted" numberOfLines={1}>
            {email || t('shell.profile.noEmail')}
          </Text>
          <Text color="$muted" fontSize="$2">
            {t('shell.profile.signedInTo', { vars: { app: t('crmApp.login.title') } })}
          </Text>
        </YStack>
      </XStack>
      <DuncitButton
        label={t('shell.profile.logout')}
        onPress={() => setAsking(true)}
        variant="outline"
        tone="danger"
        fullWidth
        icon={<MaterialIcons name="logout" size={MOBILE.iconSm} color={theme.danger?.val} />}
        testID="profile-logout"
      />
      <ConfirmDialog
        open={asking}
        title={t('shell.profile.logout')}
        message={t('crmApp.more.signOutConfirm')}
        confirmLabel={t('shell.profile.logout')}
        cancelLabel={t('shell.common.cancel')}
        danger
        onConfirm={() => {
          setAsking(false);
          fireAndForget(signOut(), logs.crmApp, 'crm-app/ProfileIdentity', 'signOut');
        }}
        onCancel={() => setAsking(false)}
        testID="profile-logout-confirm"
      />
    </YStack>
  );
}
