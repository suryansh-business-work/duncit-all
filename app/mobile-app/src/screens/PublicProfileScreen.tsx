import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { useTranslation } from '@/hooks/useTranslation';

import { useState } from 'react';
import {
  ProfileActionsMenu,
  ProfileActionsTrigger,
  ProfileBlockNotices,
  ProfileFollowActions,
  ProfileFollowRequest,
  PublicProfileBadges,
  PublicProfileHeader,
  PublicProfilePosts,
} from '@/components/public-profile';
import { StackScreen } from '@/components/StackScreen';
import { usePublicProfile } from '@/hooks/usePublicProfile';
import { useProfileBlock } from '@/hooks/useProfileBlock';
import type { RootStackParamList } from '@/navigation/types';
import { toErrorMessage } from '@/utils/errors';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { RefreshScrollView } from '@/components/PullToRefresh';

/** Owner-only shortcut into the account editor. */
function EditProfileButton({ onPress }: Readonly<{ onPress: () => void }>) {
  const { t } = useTranslation();
  return (
    <XStack
      testID="public-profile-edit"
      role="button"
      tabIndex={0}
      aria-label={t('mweb.publicProfile.editMyProfile')}
      onPress={onPress}
      alignSelf="stretch"
      height={44}
      alignItems="center"
      justifyContent="center"
      gap={spacing.sm}
      paddingHorizontal={spacing.lg}
      borderRadius={999}
      backgroundColor="$soft"
      pressStyle={PRESS_STYLE.control}
    >
      <Text fontSize={15} fontWeight="600" color="$color">
        {t('mweb.publicProfile.editMyProfile')}
      </Text>
    </XStack>
  );
}

/** A user's public profile — header, owner actions (when it's you) and badges.
 * RN twin of mWeb's PublicProfilePage. */
export function PublicProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'PublicProfile'>>();
  const userId = route.params?.userId ?? '';
  const {
    user,
    isOwner,
    meId,
    badges,
    posts,
    reload,
    reloadPosts,
    stories,
    canView,
    followStatus,
    followBusy,
    followsViewer,
    inboundRequestId,
    answerBusy,
    toggleFollow,
    answerRequest,
    isLoading,
    error,
  } = usePublicProfile(userId);
  const { t } = useTranslation();
  const block = useProfileBlock(user, reload);
  const [menuOpen, setMenuOpen] = useState(false);
  // Block / Report need a signed-in viewer, and make no sense on your own profile.
  const canAct = !!user && !!meId && !isOwner;
  const blocked = Boolean(user?.blocked_by_viewer);

  let body;
  if (isLoading && !user) {
    body = (
      <YStack flex={1} alignItems="center" justifyContent="center">
        <Spinner
          testID="public-profile-loading"
          role="progressbar"
          aria-label={t('mweb.a11y.loading')}
          color="$primary"
        />
      </YStack>
    );
  } else if (error) {
    body = (
      <Text
        testID="public-profile-error"
        role="alert"
        padding={24}
        paddingHorizontal={spacing.screen}
        color="$danger"
      >
        {toErrorMessage(error)}
      </Text>
    );
  } else if (user) {
    body = (
      <YStack flex={1}>
        <RefreshScrollView
          flex={1}
          contentContainerStyle={{ padding: 16, paddingHorizontal: spacing.screen, gap: 20 }}
        >
          {!isOwner && !blocked && inboundRequestId ? (
            <ProfileFollowRequest busy={answerBusy} onAnswer={answerRequest} />
          ) : null}
          <PublicProfileHeader user={user}>
            {isOwner || blocked ? null : (
              <ProfileFollowActions
                followStatus={followStatus}
                followsViewer={followsViewer}
                followBusy={followBusy}
                onToggleFollow={toggleFollow}
              />
            )}
            {isOwner ? <EditProfileButton onPress={() => navigation.navigate('Account')} /> : null}
          </PublicProfileHeader>
          <ProfileBlockNotices blocked={blocked} error={block.error} />
          <PublicProfileBadges badges={badges} />
          <PublicProfilePosts
            posts={posts}
            stories={stories}
            canView={canView}
            authorId={user.user_id}
            authorName={user.full_name || user.username || ''}
            authorPhoto={user.profile_photo}
            isHost={Boolean(user.is_host)}
            isOwner={isOwner}
            meId={meId}
            onPostsChanged={reloadPosts}
          />
        </RefreshScrollView>
        {canAct ? (
          <ProfileActionsMenu
            block={block}
            userId={user.user_id}
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
          />
        ) : null}
      </YStack>
    );
  } else {
    body = (
      <Text
        testID="public-profile-missing"
        padding={24}
        paddingHorizontal={spacing.screen}
        color="$muted"
      >
        User not found.
      </Text>
    );
  }

  return (
    <StackScreen
      title={t('mweb.publicProfile.profile')}
      testID="public-profile-screen"
      right={
        canAct ? (
          <ProfileActionsTrigger
            open={menuOpen}
            busy={block.busy}
            busyLabel={t(block.copy.busy)}
            onPress={() => setMenuOpen((open) => !open)}
          />
        ) : undefined
      }
    >
      {body}
    </StackScreen>
  );
}
