import { Fragment, useState } from 'react';
import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { RiseStack } from '@/animations/RiseStack';
import { DuncitButton } from '@/components/DuncitButton';
import { GroupLabel } from '@/components/GroupLabel';
import { PinnedBottomBar } from '@/components/PinnedBottomBar';
import { StackScreen } from '@/components/StackScreen';
import { PAGE_CONTENT } from '@/components/ui-standard';
import { useLoadingRegion } from '@/components/Skeleton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { referralLink, renderReferralMessage } from '@duncit/utils';

import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
import { useReferral } from '@/hooks/useReferral';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { POD_WEB_BASE } from '@/utils/pod-format';
import { useShareUrl } from '@/hooks/useShareUrl';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { ReferralCodeCard } from './ReferralCodeCard';
import { ReferredRow } from './ReferredRow';

/** How long the "copied" line stays up before it stops being news. */
const NOTICE_MS = 3000;

/**
 * Refer & Earn — my code and the three ways to pass it on. mWeb's twin.
 *
 * There is no "enter a friend's code" box any more: a code is redeemed once, at
 * signup, where it can still be checked while the form is on screen.
 */
export function ReferralScreen() {
  const { t } = useTranslation();
  const { referral, isLoading } = useReferral();
  const loadingRegion = useLoadingRegion();
  const { onPrimary } = useThemeColors();
  const barRoom = useMeasuredHeight();
  const [notice, setNotice] = useState<string | null>(null);
  const referredList = referral?.referred ?? [];

  // Handed out as a tracked duncit.com link, so the signups a member brings in
  // are attributed to their share (mWeb does the same).
  const link = useShareUrl(
    'REFERRAL',
    referral?.code ?? '',
    referral ? referralLink(referral.code, POD_WEB_BASE) : '',
  );

  const flash = (message: string) => {
    setNotice(message);
    globalThis.setTimeout(() => setNotice(null), NOTICE_MS);
  };

  const copy = (value: string, message: string) => {
    Clipboard.setStringAsync(value)
      .then(() => flash(message))
      .catch(() => undefined);
  };

  const share = () => {
    if (!referral) return;
    Share.share({
      title: t('mweb.referral.title'),
      // No `url` field: iOS repeats a link given both ways, and the message
      // already carries one.
      message: renderReferralMessage(referral.share_message, {
        code: referral.code,
        link,
        coins: referral.coins_per_referral,
      }),
    }).catch(() => undefined);
  };

  return (
    <StackScreen title={t('mweb.referral.title')} testID="referral-screen">
      {isLoading && !referral ? (
        <YStack flex={1} alignItems="center" justifyContent="center">
          <Spinner testID="referral-loading" color="$primary" {...loadingRegion} />
        </YStack>
      ) : (
        <>
          <RefreshScrollView showsVerticalScrollIndicator={false}>
            <RiseStack
              {...PAGE_CONTENT}
              gap={spacing.sectionGap}
              paddingBottom={spacing.xxl + barRoom.height}
            >
              {referral ? (
                <ReferralCodeCard
                  referral={referral}
                  onCopyCode={() => copy(referral.code, t('mweb.referral.codeCopied'))}
                  onCopyLink={() => copy(link, t('mweb.referral.linkCopied'))}
                />
              ) : null}

              {notice ? (
                <Text
                  testID="referral-notice"
                  role="status"
                  aria-live="polite"
                  fontSize={13}
                  fontWeight="600"
                  color="$accent"
                  textAlign="center"
                >
                  {notice}
                </Text>
              ) : null}

              <YStack gap={spacing.sm}>
                <GroupLabel
                  testID="referral-friends-title"
                  title={t('mweb.referral.friendsCount', { vars: { count: referredList.length } })}
                />
                {referredList.length === 0 ? (
                  <SurfaceCard padding={20}>
                    <Text testID="referral-empty" fontSize={14} color="$muted" textAlign="center">
                      {t('mweb.referral.empty')}
                    </Text>
                  </SurfaceCard>
                ) : (
                  <SurfaceCard padding={0} overflow="hidden">
                    {referredList.map((entry, index) => (
                      <Fragment key={entry.user_id}>
                        {index > 0 ? <YStack height={1} backgroundColor="$borderColor" /> : null}
                        <ReferredRow entry={entry} fallbackName={t('mweb.referral.newMember')} />
                      </Fragment>
                    ))}
                  </SurfaceCard>
                )}
              </YStack>

              {referral?.referred_by_name ? (
                <Text testID="referral-referred-by" fontSize={12} color="$muted" textAlign="center">
                  {t('mweb.referral.referredBy', { vars: { name: referral.referred_by_name } })}
                </Text>
              ) : null}
            </RiseStack>
          </RefreshScrollView>
          {referral ? (
            <PinnedBottomBar testID="referral-share-bar" onLayout={barRoom.onLayout}>
              <YStack flex={1}>
                <DuncitButton
                  testID="referral-share"
                  label={t('mweb.referral.share')}
                  size="lg"
                  fullWidth
                  icon={<MaterialIcons name="share" size={18} color={onPrimary} />}
                  onPress={share}
                />
              </YStack>
            </PinnedBottomBar>
          ) : null}
        </>
      )}
    </StackScreen>
  );
}
