import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack } from 'tamagui';
import { motion, radii } from '@duncit/auth-tokens';
import { GIFT_CARD_RATIO, giftCardArtwork, MEDIA_SCRIM } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { type GiftCardTheme } from '@/utils/gift-cards';
import { GiftCardBack } from './GiftCardBack';
import { GiftCardFace } from './GiftCardFace';

export interface GiftCardVisualProps {
  theme: GiftCardTheme;
  /** Category icon overlaid top-right; hidden when empty or it fails to load. */
  imageUrl: string;
  /** Admin-uploaded card faces; empty on both keeps the gradient card. */
  artworkFrontUrl?: string | null;
  artworkBackUrl?: string | null;
  /** Formatted face value ("₹500.00") shown large; omitted while unpicked. */
  amountLabel?: string;
  /** Owned cards only — it sits on the back, under the foil. */
  code?: string;
  /** What the foil says on a card with no code to scratch for. */
  sealedLabel?: string;
  /** How long the card lasts, named on the back when known. */
  validityMonths?: number;
  /** Second line under the title (e.g. the Pod Shop caption on the picker). */
  caption?: string;
  minHeight?: number;
  /** Dense variant for picker tiles. Never flips: the tile is itself
   * pressable, so a second control inside it would fight the tap. */
  compact?: boolean;
  testID?: string;
}

/** Room for the back's words at 360px. */
const CARD_MIN_HEIGHT = 216;

/** What a side turned away from the reader must give up: touches and speech. */
const sideProps = (shown: boolean) => ({
  pointerEvents: shown ? ('auto' as const) : ('none' as const),
  'aria-hidden': !shown,
  accessibilityElementsHidden: !shown,
  importantForAccessibility: shown ? ('auto' as const) : ('no-hide-descendants' as const),
});

/**
 * The gift card itself. It has two sides: the value on the front; on the back
 * what a pod is and, on an owned card, the code under a scratch foil. mWeb
 * renders the identical card (rule 27).
 */
export function GiftCardVisual({
  theme,
  imageUrl,
  artworkFrontUrl,
  artworkBackUrl,
  amountLabel,
  code,
  sealedLabel,
  validityMonths,
  caption,
  minHeight = 120,
  compact = false,
  testID,
}: Readonly<GiftCardVisualProps>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const reduceMotion = useReduceMotion();
  const spin = useRef(new Animated.Value(0)).current;
  const [flipped, setFlipped] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [width, setWidth] = useState(0);
  const artwork = giftCardArtwork(artworkFrontUrl, artworkBackUrl);
  const faceProps = { theme, imageUrl, amountLabel, caption, testID };

  useEffect(() => {
    const run = Animated.timing(spin, {
      toValue: flipped ? 1 : 0,
      duration: reduceMotion ? 0 : motion.slide,
      easing: Easing.bezier(...motion.standard),
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [flipped, reduceMotion, spin]);

  if (compact) {
    return <GiftCardFace {...faceProps} artworkUrl={artwork.front} minHeight={minHeight} />;
  }

  const flip = () => setFlipped((was) => !was);
  const frontRotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const backRotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] });
  const replay = <MaterialIcons name="replay" size={18} color={accent} />;

  return (
    <YStack gap={4} width="100%" maxWidth={420} alignSelf="center">
      {/* A tap anywhere on the card turns it; the button below says so out loud. */}
      <Pressable
        testID="gift-card-turner"
        accessible={false}
        onPress={flip}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        <Animated.View
          testID="gift-card-front-side"
          {...sideProps(!flipped)}
          style={[
            StyleSheet.absoluteFill,
            styles.side,
            { transform: [{ perspective: 1200 }, { rotateY: frontRotate }] },
          ]}
        >
          <GiftCardFace {...faceProps} fill artworkUrl={artwork.front} />
        </Animated.View>
        <Animated.View
          testID="gift-card-back-side"
          {...sideProps(flipped)}
          style={[styles.side, { transform: [{ perspective: 1200 }, { rotateY: backRotate }] }]}
        >
          <GiftCardBack
            theme={theme}
            artworkUrl={artwork.back || artwork.front}
            amountLabel={amountLabel}
            code={code}
            sealedLabel={sealedLabel}
            validityMonths={validityMonths}
            revealed={revealed}
            onReveal={() => setRevealed(true)}
            // Never shorter than the artwork's own shape, as on mWeb.
            minHeight={Math.max(CARD_MIN_HEIGHT, minHeight, Math.round(width / GIFT_CARD_RATIO))}
          />
        </Animated.View>
      </Pressable>
      <XStack justifyContent="center" flexWrap="wrap" gap={8}>
        <DuncitButton
          testID="gift-card-flip"
          variant="ghost"
          label={flipped ? t('mweb.giftCards.seeFront') : t('mweb.giftCards.seeBack')}
          icon={replay}
          onPress={flip}
        />
        {flipped && code && !revealed ? (
          <DuncitButton
            testID="gift-card-reveal"
            variant="ghost"
            label={t('mweb.giftCards.revealCode')}
            icon={<MaterialIcons name="visibility" size={18} color={accent} />}
            onPress={() => setRevealed(true)}
          />
        ) : null}
      </XStack>
    </YStack>
  );
}

const styles = StyleSheet.create({
  side: {
    backfaceVisibility: 'hidden',
    borderRadius: radii.xs,
    boxShadow: `0px 14px 30px ${MEDIA_SCRIM.control}`,
  },
});
