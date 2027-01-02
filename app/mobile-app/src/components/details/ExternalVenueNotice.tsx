import { ScrollView } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import type { HostVenueView } from '@duncit/utils';

import { AppImage } from '@/components/AppImage';
import { WarningBanner } from '@/components/WarningBanner';
import { useTranslation } from '@/hooks/useTranslation';

const PHOTO_STYLE = { width: 112, height: 84, borderRadius: 8 } as const;

interface Props {
  venue: Pick<HostVenueView, 'name' | 'image_urls'>;
  /** The warning alone, as checkout shows it before the member pays. */
  compact?: boolean;
}

/** Said wherever a member meets a pod at its host's own venue: Duncit has not
 * onboarded it. mWeb twin: pod-details/ExternalVenueNotice. */
export function ExternalVenueNotice({ venue, compact = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const photos = compact ? [] : venue.image_urls;
  return (
    <YStack gap={8}>
      <WarningBanner
        testID="external-venue-notice"
        title={t('mweb.hostVenue.title')}
        text={t('mweb.hostVenue.body')}
      />
      {photos.length > 0 ? (
        <YStack gap={4}>
          <Text fontSize={12} color="$muted">
            {t('mweb.hostVenue.photos')}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <XStack gap={8}>
              {photos.map((url) => (
                <AppImage
                  key={url}
                  source={{ uri: url }}
                  style={PHOTO_STYLE}
                  accessibilityLabel={t('mweb.hostVenue.photoAlt', { vars: { name: venue.name } })}
                />
              ))}
            </XStack>
          </ScrollView>
        </YStack>
      ) : null}
    </YStack>
  );
}
