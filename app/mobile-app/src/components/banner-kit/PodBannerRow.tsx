import { useState } from 'react';
import { Linking } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { radii } from '@duncit/auth-tokens';
import { logs } from '@duncit/logs';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AppImage } from '@/components/AppImage';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { GeneratePodBannersDocument } from '@/graphql/banner-kit';
import type { BannerPod } from '@/hooks/useBannerPods';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

type Slide = ResultOf<typeof GeneratePodBannersDocument>['generatePodBanners']['slides'][number];

const SLIDE_WIDTH = 92;

/** One upcoming pod, its Make banners button, and the slides once made — each opened to download. */
export function PodBannerRow({ pod }: Readonly<{ pod: BannerPod }>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const { accent, onPrimary } = useThemeColors();
  const [slides, setSlides] = useState<Slide[]>([]);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const make = async () => {
    setBusy(true);
    setError(null);
    setMade(false);
    try {
      const data = await graphqlRequest(
        GeneratePodBannersDocument,
        { pod_id: pod.id },
        { auth: true },
      );
      setSlides(data.generatePodBanners.slides);
      setMade(true);
    } catch (e) {
      setError(toErrorMessage(e));
      logs.mobileApp.warn('podBanners', 'generatePodBanners', { error: e, pod_id: pod.id });
    } finally {
      setBusy(false);
    }
  };

  const hasSlides = slides.length > 0;

  return (
    <SurfaceCard gap={12} testID={`pod-banners-${pod.id}`}>
      <YStack gap={2}>
        <Text fontSize={15} fontWeight="600" color="$color" role="heading">
          {pod.pod_title}
        </Text>
        <Text fontSize={13} color="$muted">
          {fmt.formatDateTime(pod.pod_date_time)}
        </Text>
        {made ? (
          <Text role="status" testID={`pod-banners-made-${pod.id}`} fontSize={13} color="$success">
            {[
              t('shell.podBanners.made'),
              t('shell.podBanners.slideCount', { vars: { count: slides.length } }),
            ].join(' · ')}
          </Text>
        ) : null}
      </YStack>
      {error ? (
        <Text role="alert" testID={`pod-banners-error-${pod.id}`} fontSize={13} color="$danger">
          {error}
        </Text>
      ) : null}
      {hasSlides ? (
        <XStack gap={10} flexWrap="wrap">
          {slides.map((slide, index) => (
            <YStack key={slide.url} gap={4} width={SLIDE_WIDTH} alignItems="center">
              <AppImage
                source={{ uri: slide.url }}
                accessibilityLabel={t('shell.podBanners.slideAlt', {
                  vars: { n: index + 1, title: pod.pod_title },
                })}
                style={{
                  width: SLIDE_WIDTH,
                  height: (SLIDE_WIDTH * 5) / 4,
                  borderRadius: radii.xs,
                }}
              />
              <XStack
                testID={`pod-banners-download-${pod.id}-${index}`}
                role="button"
                tabIndex={0}
                aria-label={t('shell.podBanners.download', { vars: { n: index + 1 } })}
                onPress={() => fireAndForget(Linking.openURL(slide.url))}
                alignItems="center"
                justifyContent="center"
                gap={4}
                minHeight={44}
                alignSelf="stretch"
                pressStyle={PRESS_STYLE.inline}
              >
                <MaterialIcons name="file-download" size={18} color={accent} />
                <Text fontSize={13} fontWeight="600" color="$primary">
                  {t('shell.podBanners.slide', { vars: { n: index + 1 } })}
                </Text>
              </XStack>
            </YStack>
          ))}
        </XStack>
      ) : null}
      <DuncitButton
        testID={`pod-banners-make-${pod.id}`}
        label={hasSlides ? t('shell.podBanners.remake') : t('shell.podBanners.make')}
        icon={
          <MaterialIcons name="auto-awesome" size={18} color={hasSlides ? accent : onPrimary} />
        }
        onPress={() => fireAndForget(make())}
        loading={busy}
        disabled={busy}
        variant={hasSlides ? 'soft' : 'solid'}
        fullWidth
      />
    </SurfaceCard>
  );
}
