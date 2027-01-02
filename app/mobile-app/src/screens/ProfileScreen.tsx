import { useEffect, useRef, useState } from 'react';
import type { ScrollView as RNScrollView } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { EmailVerificationSection } from '@/components/account';
import { useGoBack } from '@/hooks/useGoBack';
import { ProfileBadgesStrip } from '@/components/badges';
import { ProfileHeader } from '@/components/profile/ProfileHeader';
import { AddPostFab } from '@/components/profile/AddPostFab';
import { useFabClearance } from '@/components/profile/useFabClearance';
import { ProfileShortcuts } from '@/components/profile/ProfileShortcuts';
import { ProfileTopBar } from '@/components/profile/ProfileTopBar';
import { ProfilePostsGrid } from '@/components/profile/ProfilePostsGrid';
import { DetailSkeleton } from '@/components/Skeleton';
import { useProfile } from '@/hooks/useProfile';
import { useProfilePostUpload } from '@/hooks/useProfilePostUpload';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';
import { ProfilePodsPanel } from '@/components/profile/ProfilePodsPanel';
import { ProfileTabs, type ProfileTab } from '@/components/profile/ProfileTabs';
import { RefreshScrollView } from '@/components/PullToRefresh';

/** Profile — identity header, badges, shortcuts, then the tabs (which stay put
 * once reached) over the posts grid or pod lists. Twin of mWeb's ProfilePage. */
export function ProfileScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Profile'>>();
  const goBack = useGoBack();
  const { me, posts, isLoading, refetch } = useProfile();
  // The Home banner deep-links here to verify the email, so scroll that section
  // into view once it has reported its position — the RN twin of mWeb's
  // /profile?verifyEmail=1 scrolling to its #email-verification anchor.
  const scrollRef = useRef<RNScrollView>(null);
  const [verifyY, setVerifyY] = useState<number | null>(null);
  // On the Expo web build the param arrives from the URL as the string "true",
  // so a strict boolean check would silently disable the jump there.
  const jumpToVerify = String(route.params?.verifyEmail) === 'true';
  useEffect(() => {
    if (!jumpToVerify || verifyY === null) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, verifyY - 12), animated: true });
  }, [jumpToVerify, verifyY]);
  const { uploading, pickAndPost } = useProfilePostUpload();
  const fab = useFabClearance();
  const isHost = me?.roles.includes('HOST') ?? false;
  const isVenue = me?.roles.includes('VENUE_OWNER') ?? false;
  const [tab, setTab] = useState<ProfileTab>('posts');

  const addPost = async () => {
    await pickAndPost();
    await refetch();
  };

  const openHost = () => navigation.navigate(isHost ? 'HostManage' : 'BecomeHost');
  const openVenue = () => navigation.navigate(isVenue ? 'VenueManage' : 'RegisterVenue');

  const body = me ? (
    <YStack flex={1} testID="profile-body" onLayout={fab.onViewport}>
      {/* The tabs are the second child — the one that sticks. */}
      <RefreshScrollView
        ref={scrollRef}
        flex={1}
        stickyHeaderIndices={[1]}
        onScroll={fab.onScroll}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <YStack>
          <ProfileHeader
            me={me}
            postsCount={posts.length}
            onEdit={() => navigation.navigate('Account')}
            onChanged={() => fireAndForget(refetch())}
          />
          {/* The badges the member has actually earned, with the full catalogue
              one tap away on the Badges screen. */}
          <ProfileBadgesStrip />
          <ProfileShortcuts me={me} onOpenHost={openHost} onOpenVenue={openVenue} />
          <YStack
            testID="profile-verify-anchor"
            paddingHorizontal={spacing.screen}
            paddingTop={me.is_email_verified ? 0 : 24}
            onLayout={(e) => setVerifyY(e.nativeEvent.layout.y)}
          >
            <EmailVerificationSection
              email={me.email}
              verified={!!me.is_email_verified}
              autoSend={jumpToVerify}
              onVerified={() => fireAndForget(refetch())}
            />
          </YStack>
          <YStack height={24} />
        </YStack>
        <ProfileTabs value={tab} onChange={setTab} isHost={isHost} isOwner />
        <YStack testID="profile-panel" onLayout={fab.onPanel}>
          {tab === 'posts' ? (
            <ProfilePostsGrid
              posts={posts}
              meId={me.user_id}
              onChanged={() => fireAndForget(refetch())}
              onAddPost={() => fireAndForget(addPost())}
              uploading={uploading}
            />
          ) : null}
          {tab === 'joined' ? <ProfilePodsPanel userId={me.user_id} kind="joined" /> : null}
          {tab === 'hosted' && isHost ? (
            <ProfilePodsPanel userId={me.user_id} kind="hosted" />
          ) : null}
        </YStack>
      </RefreshScrollView>
      {tab === 'posts' ? (
        <AddPostFab
          uploading={uploading}
          shift={fab.shift}
          onPress={() => fireAndForget(addPost())}
        />
      ) : null}
    </YStack>
  ) : (
    <YStack
      flex={1}
      alignItems="center"
      justifyContent="center"
      padding={24}
      paddingHorizontal={spacing.screen}
    >
      <Text testID="profile-error" role="alert" color="$muted">
        {t('mweb.profile.loadError')}
      </Text>
    </YStack>
  );

  return (
    <YStack flex={1} testID="profile-screen" backgroundColor="$surface">
      {/* Pushed screen with no floating tab bar, so it owns both edges — the
          edge-to-edge window would otherwise clip the last row of the grid
          behind the Android navigation bar. */}
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
        <ProfileTopBar
          username={me?.username ?? null}
          onBack={goBack}
          onSettings={() => navigation.navigate('Account')}
        />
        {isLoading && !me ? <DetailSkeleton testID="profile-loading" /> : body}
      </SafeAreaView>
    </YStack>
  );
}
