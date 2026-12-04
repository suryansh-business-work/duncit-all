import { useState } from 'react';
import { Linking } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';

import { AppImage } from '@/components/AppImage';
import { DuncitButton } from '@/components/DuncitButton';
import { GeneratePodBannersDocument } from '@/graphql/banner-kit';
import type { BannerPod } from '@/hooks/useBannerPods';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

type Slide = ResultOf<typeof GeneratePodBannersDocument>['generatePodBanners']['slides'][number];

const SLIDE_WIDTH = 120;

/** One upcoming pod, its Make banners button, and the slides once made — each opened to download. */
export function PodBannerRow({ pod }: Readonly<{ pod: BannerPod }>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const { primary } = useThemeColors();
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

  return (
    <YStack gap={10} testID={`pod-banners-${pod.id}`}>
      <XStack gap={8} alignItems="center" justifyContent="space-between" flexWrap="wrap">
        <YStack flex={1} minWidth={0}>
          <Text fontSize={15} fontWeight="600" color="$color" role="heading">
            {pod.pod_title}
          </Text>
          <Text fontSize={12} color="$muted">
            {fmt.formatDateTime(pod.pod_date_time)}
          </Text>
        </YStack>
        <DuncitButton
          testID={`pod-banners-make-${pod.id}`}
          label={slides.length > 0 ? t('shell.podBanners.remake') : t('shell.podBanners.make')}
          icon={<MaterialIcons name="auto-awesome" size={18} color={primary} />}
          onPress={() => fireAndForget(make())}
          loading={busy}
          disabled={busy}
          variant="outline"
          size="sm"
        />
      </XStack>
      {error ? (
        <Text role="alert" testID={`pod-banners-error-${pod.id}`} fontSize={13} color="$danger">
          {error}
        </Text>
      ) : null}
      {made ? (
        <Text role="status" testID={`pod-banners-made-${pod.id}`} fontSize={13} color="$success">
          {t('shell.podBanners.made')}
        </Text>
      ) : null}
      {slides.length > 0 ? (
        <YStack gap={8}>
          <Text fontSize={12} color="$muted">
            {t('shell.podBanners.slideCount', { vars: { count: slides.length } })}
          </Text>
          <XStack gap={10} flexWrap="wrap">
            {slides.map((slide, index) => (
              <YStack key={slide.url} gap={6} width={SLIDE_WIDTH}>
                <AppImage
                  source={{ uri: slide.url }}
                  accessibilityLabel={t('shell.podBanners.slideAlt', {
                    vars: { n: index + 1, title: pod.pod_title },
                  })}
                  style={{ width: SLIDE_WIDTH, height: (SLIDE_WIDTH * 5) / 4, borderRadius: 8 }}
                />
                <DuncitButton
                  testID={`pod-banners-download-${pod.id}-${index}`}
                  label={t('shell.podBanners.download', { vars: { n: index + 1 } })}
                  onPress={() => fireAndForget(Linking.openURL(slide.url))}
                  variant="ghost"
                  size="sm"
                />
              </YStack>
            ))}
          </XStack>
        </YStack>
      ) : null}
    </YStack>
  );
}
