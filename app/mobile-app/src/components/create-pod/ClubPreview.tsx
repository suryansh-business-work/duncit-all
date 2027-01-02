import { useState } from 'react';
import { AppImage } from '@/components/AppImage';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { CreatePodClub } from './create-pod.types';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { ClubDetailsSheet } from './ClubDetailsSheet';

interface Props {
  club: CreatePodClub | null;
}

/** Selected-club preview — photo + name with a brief "View club details" sheet
 * (gallery, description, rating, WhatsApp chats, admin contacts). Mirrors mWeb. */
export function ClubPreview({ club }: Readonly<Props>) {
  const { muted, accent } = useThemeColors();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  if (!club) return null;
  const cover = (club.club_feature_images_and_videos ?? []).find(
    (item) => (item.type ?? 'IMAGE') === 'IMAGE',
  )?.url;
  const venueCount = club.matched_venues_count ?? 0;
  const venueLabel =
    venueCount === 1
      ? t('mweb.createPod.venueOne')
      : t('mweb.createPod.venueMany', { vars: { count: venueCount } });

  return (
    <XStack
      testID="club-preview"
      alignItems="center"
      gap={12}
      padding={12}
      borderRadius={16}
      backgroundColor="$soft"
    >
      {cover ? (
        <AppImage
          source={{ uri: cover }}
          style={{ width: 56, height: 56, borderRadius: radii.xs }}
        />
      ) : (
        <YStack
          width={56}
          height={56}
          alignItems="center"
          justifyContent="center"
          borderRadius={radii.xs}
          backgroundColor="$surface"
        >
          <MaterialIcons name="groups" size={26} color={accent} />
        </YStack>
      )}
      <YStack flex={1} gap={2}>
        <Text fontSize={15} fontWeight="600" color="$color" numberOfLines={1}>
          {club.club_name}
        </Text>
        <XStack alignItems="center" gap={4}>
          <MaterialIcons name="storefront" size={13} color={muted} />
          <Text testID="club-preview-venue-count" fontSize={12} fontWeight="500" color="$muted">
            {venueLabel}
          </Text>
        </XStack>
        <Text
          pressStyle={PRESS_STYLE.inline}
          testID="club-preview-details"
          hitSlop={12}
          role="button"
          aria-label={t('mweb.createPod.viewClubDetails')}
          onPress={() => setOpen(true)}
          fontSize={13}
          fontWeight="600"
          color="$accent"
        >
          {t('mweb.createPod.viewClubDetails')}
        </Text>
      </YStack>

      <ClubDetailsSheet club={club} open={open} onClose={close} />
    </XStack>
  );
}
