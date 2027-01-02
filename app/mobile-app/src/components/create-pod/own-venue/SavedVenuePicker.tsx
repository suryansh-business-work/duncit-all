import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  SAVED_HOST_VENUES_PREVIEW,
  savedHostVenueStatusKey,
  type SavedHostVenue,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useSavedHostVenues } from '@/hooks/useSavedHostVenues';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** The saved venue the form was filled from, or '' for none. */
  picked: string;
  onPick: (venue: SavedHostVenue) => void;
}

/** The host's own past venues: one tap fills the form. A host with none sees
 * nothing here. mWeb twin: SavedVenuePicker. */
export function SavedVenuePicker({ picked, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary, muted } = useThemeColors();
  const [all, setAll] = useState(false);
  const { venues, failed, retry } = useSavedHostVenues();

  if (failed) {
    return (
      <SurfaceCard testID="own-venue-saved-error" gap={8} padding={12}>
        <Text role="status" fontSize={13} color="$muted">
          {t('mweb.createPod.ownVenue.saved.loadFailed')}
        </Text>
        <XStack>
          <DuncitButton
            testID="own-venue-saved-retry"
            label={t('mweb.createPod.ownVenue.saved.retry')}
            onPress={retry}
            variant="outline"
            tone="neutral"
            size="sm"
          />
        </XStack>
      </SurfaceCard>
    );
  }
  if (venues === null) {
    return (
      <YStack
        testID="own-venue-saved-loading"
        height={64}
        borderRadius={16}
        backgroundColor="$soft"
        aria-busy
      />
    );
  }
  if (venues.length === 0) return null;

  return (
    <YStack testID="own-venue-saved" role="group" gap={8}>
      <YStack gap={2}>
        <Text role="heading" fontSize={14} fontWeight="600" color="$color">
          {t('mweb.createPod.ownVenue.saved.title')}
        </Text>
        <Text fontSize={12} color="$muted">
          {t('mweb.createPod.ownVenue.saved.hint')}
        </Text>
      </YStack>
      {(all ? venues : venues.slice(0, SAVED_HOST_VENUES_PREVIEW)).map((venue) => {
        const selected = venue.id === picked;
        const where =
          venue.address ||
          (venue.google_place_id ? t('mweb.createPod.ownVenue.saved.onGoogle') : '');
        const status = t(savedHostVenueStatusKey(venue.review_status));
        return (
          <XStack
            key={venue.id}
            testID={`own-venue-saved-${venue.id}`}
            tabIndex={0}
            role="button"
            aria-pressed={selected}
            aria-label={[venue.name, where, status].filter(Boolean).join(', ')}
            onPress={() => onPick(venue)}
            minHeight={56}
            alignItems="center"
            gap={12}
            paddingHorizontal={12}
            paddingVertical={8}
            borderRadius={16}
            borderWidth={1}
            borderColor={selected ? '$primary' : '$cardBorder'}
            backgroundColor="$surface"
            pressStyle={PRESS_STYLE.control}
          >
            <MaterialIcons
              name={selected ? 'check-circle' : 'history'}
              size={22}
              color={selected ? primary : muted}
            />
            <YStack flex={1}>
              <Text fontSize={14} fontWeight="600" color="$color">
                {venue.name}
              </Text>
              <Text fontSize={12} color="$muted" numberOfLines={1}>
                {where}
              </Text>
              <Text fontSize={12} color="$muted">
                {status}
              </Text>
            </YStack>
          </XStack>
        );
      })}
      {venues.length > SAVED_HOST_VENUES_PREVIEW ? (
        <XStack>
          <DuncitButton
            testID="own-venue-saved-more"
            label={
              all
                ? t('mweb.createPod.ownVenue.saved.showLess')
                : t('mweb.createPod.ownVenue.saved.showAll', { vars: { count: venues.length } })
            }
            onPress={() => setAll((value) => !value)}
            variant="outline"
            tone="neutral"
            size="sm"
          />
        </XStack>
      ) : null}
    </YStack>
  );
}
