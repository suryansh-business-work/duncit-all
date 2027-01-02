import { Linking } from 'react-native';
import { Text, YStack } from 'tamagui';

import type { ActiveAd } from '@/hooks/useActiveAds';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { MediaScrim } from '@/components/MediaScrim';
import { StoryRing } from '@/components/status/StatusTile';
import { AdMedia } from './AdMedia';

export type AdVariant = 'banner' | 'card' | 'tile';

/** Matches the sidebar rail's featured cards so it stays visually consistent. */
const CARD_HEIGHT = 132;
const BANNER_HEIGHT = 120;

/** The small "Sponsored" pill every ad surface must carry. */
export function SponsoredBadge({ testID }: Readonly<{ testID: string }>) {
  const { t } = useTranslation();
  return (
    <YStack
      testID={testID}
      paddingHorizontal={4}
      borderRadius={999}
      style={{ backgroundColor: 'rgba(0,0,0,0.75)' }}
    >
      <Text fontSize="$2" fontWeight="600" color="#ffffff" numberOfLines={1}>
        {t('mweb.ads.sponsored')}
      </Text>
    </YStack>
  );
}

/**
 * A sponsored story in StatusTile's own shape (same width, ring, picture and
 * label line). The word "Sponsored" sits across the foot of the ring; an ad with
 * no title carries it as its label instead, so it is said once either way.
 */
function AdTile({
  ad,
  testID,
  onPress,
}: Readonly<{ ad: ActiveAd; testID: string; onPress?: () => void }>) {
  const { t } = useTranslation();
  const badgeTestID = `${testID}-sponsored`;
  return (
    <YStack
      testID={testID}
      role={onPress ? 'button' : undefined}
      aria-label={ad.ad_title}
      tabIndex={onPress ? 0 : undefined}
      onPress={onPress}
      width={72}
      alignItems="center"
      gap={8}
      pressStyle={onPress ? PRESS_STYLE.control : undefined}
    >
      <YStack alignItems="center">
        <StoryRing>
          <YStack
            width={56}
            height={56}
            borderRadius={999}
            overflow="hidden"
            backgroundColor="$surface"
          >
            <AdMedia ad={ad} testID={testID} />
          </YStack>
        </StoryRing>
        {ad.ad_title ? (
          <YStack position="absolute" bottom={-6}>
            <SponsoredBadge testID={badgeTestID} />
          </YStack>
        ) : null}
      </YStack>
      <Text
        testID={ad.ad_title ? undefined : badgeTestID}
        fontSize={12}
        lineHeight={16}
        color="$color"
        numberOfLines={1}
      >
        {ad.ad_title || t('mweb.ads.sponsored')}
      </Text>
    </YStack>
  );
}

/**
 * A rounded ad card with a Sponsored badge and title caption; tapping opens the
 * advertiser link when one is set. `banner` is a flush full-width rectangle,
 * `card` self-pads to sit in the sidebar rail (the featured-card metrics) and
 * `tile` matches the StatusTile footprint for the story rail.
 *
 * `onPress` replaces the link entirely — the story rail passes it so its tile
 * opens the ad as a story instead of leaving for the advertiser's page.
 */
export function AdCard({
  ad,
  variant,
  testID,
  onPress: onPressOverride,
}: Readonly<{ ad: ActiveAd; variant: AdVariant; testID?: string; onPress?: () => void }>) {
  const id = testID ?? `ad-card-${ad.id}`;
  const redirect = ad.redirect_url;
  const openLink = redirect ? () => fireAndForget(Linking.openURL(redirect)) : undefined;
  const onPress = onPressOverride ?? openLink;
  if (variant === 'tile') {
    return <AdTile ad={ad} testID={id} onPress={onPress} />;
  }

  const rect = (
    <YStack
      testID={id}
      role={onPress ? 'button' : undefined}
      aria-label={ad.ad_title}
      tabIndex={onPress ? 0 : undefined}
      onPress={onPress}
      height={variant === 'card' ? CARD_HEIGHT : BANNER_HEIGHT}
      borderRadius={radii.xs}
      overflow="hidden"
      backgroundColor="$soft"
      pressStyle={onPress ? PRESS_STYLE.surface : undefined}
    >
      <AdMedia ad={ad} testID={id} />
      <YStack position="absolute" top={10} left={10}>
        <SponsoredBadge testID={`${id}-sponsored`} />
      </YStack>
      <YStack position="absolute" left={0} right={0} bottom={0} zIndex={1} padding={10}>
        <MediaScrim />
        <Text fontSize={13} fontWeight="600" color="white" numberOfLines={1}>
          {ad.ad_title}
        </Text>
      </YStack>
    </YStack>
  );
  if (variant === 'card') {
    return (
      <YStack paddingHorizontal={16} paddingBottom={10}>
        {rect}
      </YStack>
    );
  }
  return rect;
}
