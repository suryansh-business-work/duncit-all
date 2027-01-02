import type { ReactNode } from 'react';
import { AppImage } from '@/components/AppImage';

import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { PressScale } from '@/animations/PressScale';
import { PodCard } from '@/components/home/PodCard';
import { ScrollRail } from '@/components/ScrollRail';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useClubFollow } from '@/hooks/useFollow';
import type { SearchClubResult } from '@/hooks/useSearch';
import { radii } from '@duncit/auth-tokens';
import { coverImageUrl } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { PRESS_STYLE } from '@duncit/buttons-native';

type SearchPod = SearchClubResult['upcoming_pods'][number];

interface Props {
  result: SearchClubResult;
  categoryName: string | null;
  onOpenClub: (clubSlug: string) => void;
  onOpenPod: (pod: SearchPod) => void;
}

const followersText = (n: number) => `${n.toLocaleString('en-IN')} follower${n === 1 ? '' : 's'}`;

/** A club surfaced by search, on its own surface card — thumbnail, name,
 * category + follower count, a green Follow pill (a soft Following pill once
 * followed) and a horizontal rail of its upcoming pods. */
export function SearchClubCard({ result, categoryName, onOpenClub, onOpenPod }: Readonly<Props>) {
  const { color: ink, accent, onPrimary, muted } = useThemeColors();
  const { following, busy, toggle } = useClubFollow(result.club.id, result.is_following);
  const { club, upcoming_pods: pods } = result;
  const image = coverImageUrl(club.club_feature_images_and_videos) ?? null;
  const followers = club.followers_count + ((following ? 1 : 0) - (result.is_following ? 1 : 0));

  let body: ReactNode = null;
  if (pods.length > 0) {
    body = (
      <ScrollRail testID={`search-club-${club.club_id}-pods`} gap={12} paddingVertical={2} depth>
        {pods.map((pod) => (
          <PodCard
            key={pod.id}
            pod={pod}
            width={260}
            showPlace={false}
            onPress={() => onOpenPod(pod)}
          />
        ))}
      </ScrollRail>
    );
  } else if (club.club_description) {
    body = (
      <Text fontSize={14} color="$muted" numberOfLines={2}>
        {club.club_description}
      </Text>
    );
  }

  return (
    <SurfaceCard gap={12} testID={`search-club-${club.club_id}`}>
      <XStack alignItems="center" gap={12}>
        <PressScale
          accessibilityLabel={club.club_name}
          onPress={() => onOpenClub(club.club_id)}
          style={{ flex: 1, minWidth: 0 }}
        >
          <XStack alignItems="center" gap={12} flex={1} minWidth={0}>
            <YStack
              width={52}
              height={52}
              borderRadius={radii.xs}
              overflow="hidden"
              backgroundColor="$soft"
              alignItems="center"
              justifyContent="center"
            >
              {image ? (
                <AppImage
                  source={{ uri: image }}
                  style={{ width: '100%', height: '100%' }}
                  resizeMode="cover"
                />
              ) : (
                <MaterialIcons name="groups" size={26} color={accent} />
              )}
            </YStack>
            <YStack flex={1} minWidth={0} gap={2}>
              <Text
                fontSize={16}
                fontWeight="600"
                color="$color"
                numberOfLines={1}
                textAlign="left"
              >
                {club.club_name}
              </Text>
              <XStack alignItems="center" gap={8} flexWrap="wrap">
                {categoryName ? (
                  <Text fontSize={12} fontWeight="500" color="$muted" numberOfLines={1}>
                    {categoryName}
                  </Text>
                ) : null}
                <XStack alignItems="center" gap={4}>
                  <MaterialIcons name="people" size={14} color={muted} />
                  <Text fontSize={12} fontWeight="500" color="$muted" numberOfLines={1}>
                    {followersText(followers)}
                  </Text>
                </XStack>
              </XStack>
            </YStack>
          </XStack>
        </PressScale>
        {following ? (
          <XStack
            testID={`search-following-${club.club_id}`}
            alignItems="center"
            gap={4}
            height={32}
            paddingHorizontal={12}
            borderRadius={999}
            backgroundColor="$soft"
            justifyContent="center"
          >
            <MaterialIcons name="check" size={15} color={ink} />
            <Text fontSize={13} fontWeight="600" color="$color">
              Following
            </Text>
          </XStack>
        ) : (
          <XStack
            testID={`search-follow-${club.club_id}`}
            role="button"
            tabIndex={0}
            hitSlop={6}
            aria-label={`Follow ${club.club_name}`}
            onPress={toggle}
            disabled={busy}
            opacity={busy ? 0.6 : 1}
            alignItems="center"
            gap={4}
            height={32}
            paddingHorizontal={12}
            borderRadius={999}
            backgroundColor="$primary"
            justifyContent="center"
            pressStyle={PRESS_STYLE.solid}
          >
            <MaterialIcons name="person-add-alt" size={15} color={onPrimary} />
            <Text fontSize={13} fontWeight="600" color="$onPrimary">
              Follow
            </Text>
          </XStack>
        )}
      </XStack>
      {body}
    </SurfaceCard>
  );
}
