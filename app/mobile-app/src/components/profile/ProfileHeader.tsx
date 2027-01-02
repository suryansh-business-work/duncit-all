import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { DuncitButton } from '@/components/DuncitButton';
import { ProfileAvatar } from '@/components/profile/ProfileAvatar';
import { ProfileStat } from '@/components/profile/ProfileStat';
import { useRoleLabels } from '@/hooks/useMe';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { ProfileMe } from '@/hooks/useProfile';
import type { RootStackParamList } from '@/navigation/types';
import { shareProfile } from '@/utils/share';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  me: ProfileMe;
  postsCount: number;
  onEdit: () => void;
  onChanged?: () => void | Promise<void>;
}

/** Profile identity — photo beside the counts, then the name, roles, bio and
 * the Edit / Share pair. Tapping followers or following opens that list.
 * mWeb twin: profile-page/ProfileHeader. */
export function ProfileHeader({ me, postsCount, onEdit, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const { labelFor } = useRoleLabels();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const openFollow = (tab: 'followers' | 'following') =>
    navigation.navigate('Follow', { userId: me.user_id, tab });
  const initial = (me.first_name?.[0] ?? me.full_name?.[0] ?? 'U').toUpperCase();
  // Every member is a USER; only what they are besides that is worth a line.
  const roles = me.roles.filter((role) => role !== 'USER');

  return (
    <YStack paddingHorizontal={spacing.screen} paddingTop={8}>
      <XStack alignItems="center" gap={24}>
        <ProfileAvatar photo={me.profile_photo} initial={initial} size={88} onChanged={onChanged} />
        <XStack flex={1}>
          <ProfileStat
            testID="profile-posts"
            value={postsCount}
            label={t('mweb.profile.tabPosts')}
          />
          <ProfileStat
            testID="profile-followers"
            value={me.followers_count}
            label={t('mweb.followList.followers')}
            onPress={() => openFollow('followers')}
          />
          <ProfileStat
            testID="profile-following"
            value={me.following_count}
            label={t('mweb.follow.following')}
            onPress={() => openFollow('following')}
          />
        </XStack>
      </XStack>

      {/* The tick beside the NAME is the only thing that says the email is
          verified (mWeb shows the same, rule 27). */}
      <XStack alignItems="center" gap={4} marginTop={16}>
        <Text
          testID="profile-header-name"
          role="heading"
          fontSize={18}
          lineHeight={24}
          fontWeight="700"
          color="$color"
          numberOfLines={1}
          flexShrink={1}
        >
          {me.full_name ?? 'User'}
        </Text>
        {me.is_email_verified ? (
          <XStack
            testID="profile-verified"
            accessible
            role="img"
            aria-label={t('mweb.profile.otpVerifiedAnimation')}
          >
            <MaterialIcons name="verified" size={17} color={accent} />
          </XStack>
        ) : null}
      </XStack>
      {roles.length > 0 ? (
        <Text testID="profile-roles" fontSize={12.5} lineHeight={18} color="$muted">
          {roles.map((role) => labelFor(role)).join(' · ')}
        </Text>
      ) : null}
      {me.bio ? (
        <Text fontSize={14} color="$color" lineHeight={20} marginTop={8}>
          {me.bio}
        </Text>
      ) : null}

      <XStack gap={12} marginTop={16}>
        <YStack flex={1}>
          <DuncitButton
            testID="profile-edit"
            label={t('mweb.account.editProfile')}
            fullWidth
            onPress={onEdit}
          />
        </YStack>
        <YStack flex={1}>
          <DuncitButton
            testID="profile-share"
            label={t('mweb.common.shareProfile')}
            variant="soft"
            tone="neutral"
            fullWidth
            onPress={() => shareProfile(me.user_id, me.full_name ?? 'Profile', me.username)}
          />
        </YStack>
      </XStack>
    </YStack>
  );
}
