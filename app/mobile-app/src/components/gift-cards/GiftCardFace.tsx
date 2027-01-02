import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MEDIA_SCRIM } from '@duncit/utils';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Text, XStack, YStack } from 'tamagui';

import { GiftCardScopeType } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { giftCardGradient, type GiftCardTheme } from '@/utils/gift-cards';

const INK = '#ffffff';
const INK_SOFT = 'rgba(255,255,255,0.85)';
/** Sits under the copy so white text stays readable over any uploaded photo. */
const SCRIM = { backgroundColor: MEDIA_SCRIM.text } as const;

export interface GiftCardFaceProps {
  theme: GiftCardTheme;
  /** Category icon shown top-right on a gradient face; artwork replaces it. */
  imageUrl: string;
  /** The uploaded front artwork; empty falls back to the gradient design. */
  artworkUrl: string;
  amountLabel?: string;
  caption?: string;
  minHeight?: number;
  /** Stretch to the parent instead of sizing to content: on a two-sided card
   * the back sets the height and the front fills it. */
  fill?: boolean;
  testID?: string;
}

/**
 * The FRONT of the gift card (the reverse is GiftCardBack). With artwork it renders the uploaded image full
 * bleed under a scrim; without it, the generated gradient card the feature has
 * always drawn. An artwork URL that fails to load falls back to the gradient,
 * so a deleted upload never leaves a blank card behind. Twin of mWeb's
 * GiftCardFace (rule 27).
 */
export function GiftCardFace({
  theme,
  imageUrl,
  artworkUrl,
  amountLabel,
  caption,
  minHeight = 120,
  fill = false,
  testID,
}: Readonly<GiftCardFaceProps>) {
  const { t } = useTranslation();
  const [artworkFailed, setArtworkFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const [start, end] = giftCardGradient(theme);
  const isShop = theme.scope_type === GiftCardScopeType.Shop;
  const themeTitle = isShop ? t('mweb.giftCards.shopTheme') : theme.scope_name;
  const title = theme.design_name || themeTitle;
  const showArtwork = !!artworkUrl && !artworkFailed;
  // Over artwork only full white reads at 4.5:1.
  const softInk = showArtwork ? INK : INK_SOFT;
  const showIcon = !showArtwork && !!imageUrl && !iconFailed;

  return (
    <LinearGradient
      colors={[start, end]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[{ borderRadius: 16, overflow: 'hidden' }, fill ? { flex: 1 } : null]}
    >
      {showArtwork ? (
        <>
          <Image
            source={{ uri: artworkUrl }}
            accessibilityLabel={t('mweb.giftCards.cardFront')}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            onError={() => setArtworkFailed(true)}
          />
          <View style={[StyleSheet.absoluteFill, SCRIM]} />
        </>
      ) : null}
      <YStack
        testID={testID}
        flex={fill ? 1 : undefined}
        padding={14}
        minHeight={minHeight}
        justifyContent="space-between"
      >
        <XStack alignItems="center" justifyContent="space-between" gap={10}>
          <YStack flex={1} gap={2}>
            <Text color={INK} fontSize={14} fontWeight="700" numberOfLines={1}>
              {title}
            </Text>
            {caption ? (
              <Text color={softInk} fontSize={11} numberOfLines={2}>
                {caption}
              </Text>
            ) : null}
          </YStack>
          {showIcon ? (
            <Image
              source={{ uri: imageUrl }}
              style={{ width: 34, height: 34, borderRadius: 8 }}
              accessible={false}
              contentFit="cover"
              onError={() => setIconFailed(true)}
            />
          ) : null}
        </XStack>
        {amountLabel ? (
          <Text color={INK} fontSize={24} fontWeight="800" paddingTop={10}>
            {amountLabel}
          </Text>
        ) : null}
      </YStack>
    </LinearGradient>
  );
}
