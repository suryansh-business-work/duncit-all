import { useWatch, type Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { normalizeInstagramHandle, type BannerKitValues } from '@duncit/forms/schemas';

import { AppImage } from '@/components/AppImage';
import { useTranslation } from '@/hooks/useTranslation';
import { previewBackground, type BannerKitEntity } from './banner-kit.types';

const LOGO = 40;

interface Props {
  entity: BannerKitEntity;
  name: string;
  control: Control<BannerKitValues>;
}

/**
 * A rough, static look at the kit's slide in the carousel — "The venue" or
 * "Meet your host" — drawn as the partner types (the Partner app's
 * BannerKitPreview). It is not the banner engine's render. The partner's own
 * colour fills the slide (previewBackground). The words sit on the app's surface, so they read on
 * any colour the partner picks.
 */
export function BannerKitPreview({ entity, name, control }: Readonly<Props>) {
  const { t } = useTranslation();
  const [logoUrl, instagram, photos, tagline, brandColor] = useWatch({
    control,
    name: ['logo_url', 'instagram_handle', 'photos', 'tagline', 'brand_color'],
  });
  const background = previewBackground(brandColor);
  const photo = photos[0]?.url;
  const handle = normalizeInstagramHandle(instagram);
  const heading =
    entity === 'VENUE' ? t('shell.bannerKit.previewVenue') : t('shell.bannerKit.previewHost');

  return (
    <YStack gap={8} testID="banner-kit-preview">
      <Text fontSize={14} fontWeight="600" color="$color" role="heading">
        {t('shell.bannerKit.preview')}
      </Text>
      <YStack
        testID="banner-kit-preview-slide"
        aria-hidden
        backgroundColor={background}
        aspectRatio={4 / 5}
        padding={14}
        borderRadius={16}
        overflow="hidden"
        gap={10}
      >
        <XStack
          gap={8}
          alignItems="center"
          backgroundColor="$surface"
          borderRadius={12}
          padding={8}
        >
          {logoUrl ? (
            <AppImage
              testID="banner-kit-preview-logo"
              source={{ uri: logoUrl }}
              style={{ width: LOGO, height: LOGO, borderRadius: entity === 'VENUE' ? 8 : LOGO / 2 }}
            />
          ) : null}
          <YStack flex={1}>
            <Text fontSize={11} color="$muted">
              {heading}
            </Text>
            <Text fontSize={15} fontWeight="700" color="$color" numberOfLines={1}>
              {name}
            </Text>
          </YStack>
        </XStack>
        <YStack flex={1} borderRadius={12} overflow="hidden" backgroundColor="$soft">
          {photo ? (
            <AppImage
              testID="banner-kit-preview-photo"
              source={{ uri: photo }}
              style={{ width: '100%', height: '100%' }}
            />
          ) : null}
        </YStack>
        {tagline || handle ? (
          <YStack backgroundColor="$surface" borderRadius={12} padding={8} gap={2}>
            {tagline ? (
              <Text fontSize={13} fontWeight="700" color="$color">
                {tagline}
              </Text>
            ) : null}
            {handle ? (
              <Text testID="banner-kit-preview-handle" fontSize={12} color="$muted">
                @{handle}
              </Text>
            ) : null}
          </YStack>
        ) : null}
      </YStack>
      <Text fontSize={12} color="$muted">
        {t('shell.bannerKit.previewHint')}
      </Text>
    </YStack>
  );
}
