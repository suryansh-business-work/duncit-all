import { useEffect, useState, type ReactNode } from 'react';
import { Image, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialIcons } from '@expo/vector-icons';
import { Theme, XStack, YStack } from 'tamagui';
import { auth, radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';
import { currentStudio } from '@studio/variant/currentStudio';
import { DeviceEntry } from '@studio/venueSmart/device/DeviceEntry';

import { useLoginSlides } from './useLoginSlides';

/** How long each picture stays before the next. */
export const SLIDE_MS = 4000;
/** A full touch target (the app's floor is 44). */
const BUTTON = 44;
const DOT = 8;

const { scrim } = auth.hero;
/** Clear photo at the top, the scrim where the heading begins (the member hero's fade). */
const SCRIM_FADE = [scrim.clear, scrim.ground] as const;

/** Its name says what pressing it does next (WCAG 2.2.2: moving pictures can be stopped). */
function PauseButton({ paused, onToggle }: Readonly<{ paused: boolean; onToggle: () => void }>) {
  const { t } = useStudioCopy();
  const { color } = useThemeColors();
  return (
    <XStack
      testID="login-slider-pause"
      role="button"
      aria-label={t(paused ? 'studioApp.login.play' : 'studioApp.login.pause')}
      aria-pressed={paused}
      accessibilityState={{ selected: paused }}
      tabIndex={0}
      onPress={onToggle}
      width={BUTTON}
      height={BUTTON}
      borderRadius={radii.pill}
      alignItems="center"
      justifyContent="center"
      backgroundColor="$surface"
      borderWidth={1}
      borderColor="$cardBorder"
      pressStyle={PRESS_STYLE.surface}
    >
      <MaterialIcons name={paused ? 'play-arrow' : 'pause'} size={24} color={color} />
    </XStack>
  );
}

interface LoginSliderProps {
  /** The pictures' clear height above the heading. */
  room: number;
  children: ReactNode;
}

/**
 * The studio apps' sign-in hero: the member app's AuthHero layout (pictures
 * clear across `room`, fading into the scrim the heading sits on, drawn in the
 * dark theme so the heading keeps AA over any picture), with the one picture
 * swapped for a slider of the app's own — venues for Venue Studio, workshops
 * for Host Studio and so on, or whatever Admin > Login Pages set.
 *
 * A picture changes every few seconds. A pause control stops it, and a device
 * set to Reduce Motion never starts it. Venue Studio adds "Use as a venue
 * device" across the top, the way into pairing a counter or kitchen phone.
 */
export function LoginSlider({ room, children }: Readonly<LoginSliderProps>) {
  const slides = useLoginSlides();
  const reduceMotion = useReduceMotion();
  const { t } = useStudioCopy();
  const [paused, setPaused] = useState(false);
  const [index, setIndex] = useState(0);
  const count = slides.length;
  const shown = index % count;
  const moving = !paused && !reduceMotion && count > 1;

  useEffect(() => {
    if (!moving) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % count), SLIDE_MS);
    return () => clearInterval(timer);
  }, [moving, count]);

  return (
    <YStack testID="auth-hero" overflow="hidden">
      <YStack position="absolute" top={0} left={0} right={0} bottom={0} pointerEvents="none">
        {slides.map((source, i) => (
          <Image
            // The list is fixed for the screen's life (bundled, or Admin's); order is identity.
            key={i}
            testID={`login-slide-${i}`}
            source={source}
            style={[StyleSheet.absoluteFill, { opacity: i === shown ? 1 : 0 }]}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        ))}
      </YStack>
      <YStack height={room} pointerEvents="box-none">
        <LinearGradient
          testID="auth-hero-fade"
          colors={SCRIM_FADE}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        {count > 1 && (
          <Theme name="dark">
            <XStack position="absolute" right={16} bottom={8} gap={12} alignItems="center">
              <XStack
                testID="login-slider-dots"
                gap={6}
                aria-label={t('studioApp.login.slide', { vars: { n: shown + 1, total: count } })}
              >
                {slides.map((_, i) => (
                  <YStack
                    key={i}
                    width={DOT}
                    height={DOT}
                    borderRadius={radii.pill}
                    backgroundColor="$color"
                    opacity={i === shown ? 1 : 0.4}
                  />
                ))}
              </XStack>
              {!reduceMotion && (
                <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} />
              )}
            </XStack>
          </Theme>
        )}
        {currentStudio().id === 'venue' && <DeviceEntry />}
      </YStack>
      <Theme name="dark">
        <YStack backgroundColor={scrim.ground}>{children}</YStack>
      </Theme>
    </YStack>
  );
}
