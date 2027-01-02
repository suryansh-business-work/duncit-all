import { Linking, ScrollView } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';

import { AppImage } from '@/components/AppImage';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { HostVenuePlaceDocument } from '@/graphql/own-venue';
import { useSettledQuery } from '@/hooks/useSettledQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';
import { GOOGLE_MAPS_ATTRIBUTION } from '@duncit/utils';

const PHOTO_STYLE = { width: 112, height: 84, borderRadius: radii.xs } as const;

interface Props {
  placeId: string;
  sessionToken: string;
  onRemove: () => void;
}

/** The picked place as Google has it now: read live, never saved, each photo
 * with its author (Google's terms). mWeb twin. */
export function OwnVenuePlacePreview({ placeId, sessionToken, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const { result: place } = useSettledQuery(
    { place_id: placeId, session_token: sessionToken },
    (vars) =>
      graphqlRequest(HostVenuePlaceDocument, vars, { auth: true }).then(
        (res) => res.hostVenuePlace,
      ),
    t('mweb.createPod.ownVenue.searchUnavailable'),
    'OwnVenuePlacePreview',
  );

  return (
    <SurfaceCard testID="own-venue-place" gap={8} padding={12}>
      <Text fontSize={14} fontWeight="600" color="$color">
        {place?.name ?? t('mweb.createPod.ownVenue.linked')}
      </Text>
      {place ? (
        <>
          <Text fontSize={12} color="$muted">
            {place.address}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <XStack gap={8}>
              {place.photos.map((photo) => (
                <YStack key={photo.url} width={PHOTO_STYLE.width} gap={2}>
                  <AppImage
                    source={{ uri: photo.url }}
                    style={PHOTO_STYLE}
                    accessibilityLabel={place.name}
                  />
                  <Text
                    fontSize={11}
                    color="$accent"
                    numberOfLines={1}
                    role="link"
                    onPress={() => {
                      if (photo.author_url) fireAndForget(Linking.openURL(photo.author_url));
                    }}
                  >
                    {photo.author_name}
                  </Text>
                </YStack>
              ))}
            </XStack>
          </ScrollView>
          {/* Google's attribution: its own name, never translated. */}
          <Text fontSize={11} color="$muted">
            {GOOGLE_MAPS_ATTRIBUTION}
          </Text>
        </>
      ) : null}
      <XStack>
        <DuncitButton
          testID="own-venue-place-remove"
          label={t('mweb.createPod.ownVenue.unlink')}
          onPress={onRemove}
          variant="outline"
          tone="neutral"
          size="sm"
        />
      </XStack>
    </SurfaceCard>
  );
}
