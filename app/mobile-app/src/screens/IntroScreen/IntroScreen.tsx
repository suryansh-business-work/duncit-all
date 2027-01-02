import { useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Theme, YStack } from 'tamagui';
import { auth, spacing } from '@duncit/auth-tokens';

import { PageRise } from '@/animations/PageRise';
import { AppImage } from '@/components/AppImage';
import { AuthWordmark } from '@/components/AuthWordmark';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { useIntroSlides } from '@/screens/IntroScreen/useIntroSlides';
import { useIntroStore } from '@/stores/intro.store';
import { IntroArtwork } from './IntroArtwork';
import { IntroCard } from './IntroCard';

const SLIDES = [
  { id: 'find', title: 'mweb.intro.findTitle', body: 'mweb.intro.findBody' },
  { id: 'meet', title: 'mweb.intro.meetTitle', body: 'mweb.intro.meetBody' },
  { id: 'ticket', title: 'mweb.intro.ticketTitle', body: 'mweb.intro.ticketBody' },
] as const;

const { scrim } = auth.hero;
const SCRIM_FADE = [scrim.clear, scrim.ground] as const;
/** How far the pictures behind the slides are softened and darkened. */
const BACKDROP_BLUR = 24;
const BACKDROP_DIM = 0.55;
const WORDMARK_SIZE = 32;

/**
 * The first-visit slider, before sign-in: three things the app does, swiped by
 * hand (nothing advances on its own), over Admin's pictures. Leaving it by
 * either door marks it seen, so it is shown once per install; the login
 * screen's "Getting started" opens it again on top of itself.
 */
export function IntroScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const pictures = useIntroSlides();
  const markSeen = useIntroStore((s) => s.markSeen);
  const { width } = useWindowDimensions();
  const scroller = useRef<ScrollView>(null);
  const [slide, setSlide] = useState<(typeof SLIDES)[number]>(SLIDES[0]);
  const index = SLIDES.indexOf(slide);

  /** Shows a page; an overscroll past either end is no page and changes nothing. */
  const show = (page: number) => {
    const next = SLIDES[page];
    if (next) setSlide(next);
  };
  const select = (page: number) => {
    show(page);
    scroller.current?.scrollTo({ x: page * width, animated: true });
  };
  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    show(Math.round(event.nativeEvent.contentOffset.x / width));
  };
  const leave = (to: 'Signup' | 'Login') => {
    markSeen();
    // Opened from the login screen: that screen is underneath, so go back to it.
    if (to === 'Login' && navigation.canGoBack()) navigation.goBack();
    else navigation.replace(to);
  };

  return (
    <Theme name="dark">
      <YStack flex={1} backgroundColor="$background" testID="intro-screen">
        <StatusBar style="light" />
        <YStack style={StyleSheet.absoluteFill} pointerEvents="none">
          {pictures.length > 0 ? (
            <AppImage
              testID="intro-backdrop"
              source={pictures[index % pictures.length]}
              style={StyleSheet.absoluteFill}
              blurRadius={BACKDROP_BLUR}
            />
          ) : null}
          <YStack
            style={StyleSheet.absoluteFill}
            backgroundColor={scrim.ground}
            opacity={BACKDROP_DIM}
          />
          <LinearGradient colors={SCRIM_FADE} style={StyleSheet.absoluteFill} />
        </YStack>
        <SafeAreaView style={{ flex: 1 }}>
          <YStack paddingHorizontal={spacing.screen} paddingTop={12}>
            <AuthWordmark size={WORDMARK_SIZE} />
          </YStack>
          <PageRise>
            <ScrollView
              ref={scroller}
              testID="intro-pager"
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={settle}
              contentContainerStyle={{ flexGrow: 1 }}
            >
              {SLIDES.map(({ id }) => (
                <IntroArtwork key={id} slide={id} pictures={pictures} width={width} />
              ))}
            </ScrollView>
          </PageRise>
          <IntroCard
            title={t(slide.title)}
            body={t(slide.body)}
            index={index}
            count={SLIDES.length}
            onSelect={select}
            onStart={() => leave('Signup')}
            onLogin={() => leave('Login')}
          />
        </SafeAreaView>
      </YStack>
    </Theme>
  );
}
