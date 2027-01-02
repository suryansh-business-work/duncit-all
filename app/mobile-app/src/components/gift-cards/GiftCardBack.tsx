import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { MEDIA_SCRIM } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { giftCardGradient, type GiftCardTheme } from '@/utils/gift-cards';
import { GiftCardScratch } from './GiftCardScratch';

const INK = '#ffffff';
const SCRIM = { backgroundColor: MEDIA_SCRIM.text } as const;

interface Props {
  theme: GiftCardTheme;
  /** The picture behind the words, softened; empty keeps the gradient. */
  artworkUrl: string;
  amountLabel?: string;
  code?: string;
  /** What the foil says when there is no code to scratch for yet. */
  sealedLabel?: string;
  /** How long the card lasts, when the screen knows it. */
  validityMonths?: number;
  revealed: boolean;
  onReveal: () => void;
  minHeight: number;
}

/** The reverse of a gift card: what a pod is, and the code under its foil.
 * mWeb twin: GiftCardBack. */
export function GiftCardBack({
  theme,
  artworkUrl,
  amountLabel,
  code,
  sealedLabel,
  validityMonths,
  revealed,
  onReveal,
  minHeight,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [artworkFailed, setArtworkFailed] = useState(false);
  const [start, end] = giftCardGradient(theme);
  const showArtwork = !!artworkUrl && !artworkFailed;
  const foilLabel = code
    ? t('mweb.giftCards.scratchHere')
    : (sealedLabel ?? t('mweb.giftCards.scratchAfterBuy'));

  return (
    <LinearGradient
      testID="gift-card-back"
      // Under a picture only the dark end: the bright one can bleed through at the rounded edge.
      colors={[start, showArtwork ? start : end]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      {showArtwork ? (
        <Image
          source={{ uri: artworkUrl }}
          accessibilityLabel={t('mweb.giftCards.cardBack')}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={24}
          onError={() => setArtworkFailed(true)}
        />
      ) : null}
      <View style={[StyleSheet.absoluteFill, SCRIM]} />
      <YStack
        testID="gift-card-back-content"
        paddingTop={14}
        paddingHorizontal={20}
        paddingBottom={spacing.md}
        gap={spacing.xs}
        minHeight={minHeight}
        justifyContent="space-between"
      >
        <XStack gap={spacing.sm} alignItems="center" justifyContent="space-between">
          <Text flexShrink={1} color={INK} fontSize={17} fontWeight="700">
            {t('mweb.giftCards.wordmark')}
          </Text>
          <Text color={INK} fontSize={17} fontWeight="700">
            {amountLabel}
          </Text>
        </XStack>
        <YStack gap={2}>
          <Text color={INK} fontSize={15.5} fontWeight="700">
            {t('mweb.giftCards.podQuestion')}
          </Text>
          <Text color={INK} fontSize={12.5} lineHeight={17}>
            {t('mweb.giftCards.podDefinition')}
          </Text>
        </YStack>
        <GiftCardScratch
          key={code}
          code={code}
          label={foilLabel}
          revealed={revealed}
          onReveal={onReveal}
        />
        <Text color={INK} fontSize={12}>
          {validityMonths
            ? t('mweb.giftCards.coinsNoteValid', { vars: { months: validityMonths } })
            : t('mweb.giftCards.coinsNote')}
        </Text>
      </YStack>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.xs, overflow: 'hidden' },
});
