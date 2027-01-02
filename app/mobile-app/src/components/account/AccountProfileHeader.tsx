import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { ProfileAvatar } from '@/components/profile/ProfileAvatar';
import type { AccountMe } from '@/hooks/useAccount';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { hitSlopFor } from '@/utils/hit-slop';
import { shareProfile } from '@/utils/share';

export interface AccountProfileHeaderProps {
  me: AccountMe;
  onEdit: () => void;
  /** Refresh the screen after the photo/story changes. */
  onChanged?: () => void | Promise<void>;
}

/** Who you are: photo (with the story control), name and handle, then Share and
 * Edit. Bio and roles are on the profile itself. mWeb twin: AccountProfileHeader. */
export function AccountProfileHeader({
  me,
  onEdit,
  onChanged,
}: Readonly<AccountProfileHeaderProps>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const initial = (me.first_name?.[0] ?? 'U').toUpperCase();
  const name = me.full_name || `${me.first_name} ${me.last_name}`.trim();

  return (
    <XStack testID="account-profile-header" alignItems="center" gap={8} paddingHorizontal={8}>
      <ProfileAvatar photo={me.profile_photo} initial={initial} size={56} onChanged={onChanged} />
      <YStack flex={1}>
        <Text
          testID="account-profile-name"
          role="heading"
          fontSize={17}
          fontWeight="700"
          color="$color"
        >
          {name}
        </Text>
        {me.username ? (
          <Text fontSize={13} color="$muted" numberOfLines={1}>
            @{me.username}
          </Text>
        ) : null}
      </YStack>
      <XStack
        hitSlop={hitSlopFor(40)}
        testID="account-share"
        role="button"
        aria-label={t('mweb.common.shareProfile')}
        tabIndex={0}
        onPress={() => shareProfile(me.user_id, me.full_name ?? name, me.username)}
        width={40}
        height={40}
        borderRadius={20}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$surface"
        pressStyle={PRESS_STYLE.control}
      >
        <MaterialIcons name="share" size={18} color={color} />
      </XStack>
      <XStack
        hitSlop={hitSlopFor(40)}
        testID="account-edit"
        role="button"
        aria-label={t('mweb.account.editProfile')}
        tabIndex={0}
        onPress={onEdit}
        height={40}
        paddingHorizontal={16}
        borderRadius={20}
        alignItems="center"
        backgroundColor="$surface"
        pressStyle={PRESS_STYLE.control}
      >
        <Text fontSize={14} fontWeight="700" color="$accent">
          {t('mweb.account.editShort')}
        </Text>
      </XStack>
    </XStack>
  );
}
