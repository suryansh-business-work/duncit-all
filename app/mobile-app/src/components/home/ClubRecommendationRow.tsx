import { useCallback, useEffect, useMemo, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Avatar, Text, XStack, YStack } from 'tamagui';

import { HomeSection } from '@/components/home/HomeSection';
import { AIRY_SPACE } from '@/components/ui-standard';
import { FollowClubDocument } from '@/graphql/following';
import { graphqlRequest } from '@/services/graphql.client';
import { useFollowingStore } from '@/stores/following.store';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { clubImageUrl, clubMetaText } from '@/utils/club-format';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { HomeClub } from '@/hooks/useHomeFeed';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { preferMatching } from '@duncit/utils';

interface Props {
  clubs: HomeClub[];
  onOpenClub: (club: HomeClub) => void;
}

/**
 * Random club recommendation (mock: "The Smashers United · Join Club"). One
 * club is picked at random per visit — preferring clubs the viewer doesn't
 * follow yet, on their sign-up interests — and Join follows it in place.
 * Tamagui twin of mWeb's row.
 */
export function ClubRecommendationRow({ clubs, onOpenClub }: Readonly<Props>) {
  const { accent } = useThemeColors();
  const { t } = useTranslation();
  // Followed ids come from the same store the Following tab reads, so a join
  // here flips that tab too.
  const followingData = useFollowingStore((s) => s.data);
  const refreshFollowing = useFollowingStore((s) => s.fetch);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    refreshFollowing();
  }, [refreshFollowing]);
  const followedIds = useMemo(
    () => new Set(followingData?.me?.following_club_ids ?? []),
    [followingData?.me?.following_club_ids],
  );
  const isFollowing = useCallback((id: string) => followedIds.has(id), [followedIds]);
  const follow = useCallback(
    (id: string) => {
      setBusy(true);
      fireAndForget(
        graphqlRequest(FollowClubDocument, { clubId: id }, { auth: true })
          .then(() => refreshFollowing(true))
          .finally(() => setBusy(false)),
      );
    },
    [refreshFollowing],
  );

  // Stable per mount: the id is rolled once and re-resolved on refetches, so a
  // background refresh never swaps the recommendation mid-view.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const club = useMemo(() => {
    const byId = pickedId ? clubs.find((c) => c.id === pickedId) : null;
    if (byId) return byId;
    if (clubs.length === 0) return null;
    const fresh = clubs.filter((c) => !isFollowing(c.id));
    const pool = fresh.length > 0 ? fresh : clubs;
    const picks = preferMatching(pool);
    const next = picks[Math.floor(Math.random() * picks.length)];
    if (next) setPickedId(next.id);
    return next ?? null;
    // isFollowing is deliberately absent: a follow must not re-roll the pick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubs, pickedId]);

  if (!club) return null;

  const image = clubImageUrl(club);
  const meta = clubMetaText(club, t);
  const joined = isFollowing(club.id);
  const verified = club.is_verified === true;
  const verifiedWord = verified ? t('mweb.explore.verifiedClub') : '';
  const openLabel = [club.club_name, verifiedWord, meta].filter(Boolean).join(', ');

  return (
    <HomeSection testID="club-recommendation" title={t('mweb.home.clubYouMayLike')}>
      <XStack alignItems="center" gap={16} paddingHorizontal={AIRY_SPACE.gutter}>
        {/* The club link and Join sit side by side: an accessible card would hide
          the nested Join button from VoiceOver (4.1.2). */}
        <XStack
          testID="club-recommendation-open"
          role="button"
          aria-label={openLabel}
          tabIndex={0}
          onPress={() => onOpenClub(club)}
          flex={1}
          minWidth={0}
          alignItems="center"
          gap={16}
          pressStyle={PRESS_STYLE.surface}
        >
          <Avatar circular size={56}>
            {image ? <Avatar.Image src={image} /> : null}
            <Avatar.Fallback backgroundColor="$soft" alignItems="center" justifyContent="center">
              <Text color="$color" fontSize={16} fontWeight="600">
                {club.club_name?.[0]?.toUpperCase() ?? 'C'}
              </Text>
            </Avatar.Fallback>
          </Avatar>
          <YStack flex={1} minWidth={0}>
            <XStack alignItems="center" gap={4} minWidth={0}>
              <Text
                fontSize={16}
                lineHeight={24}
                fontWeight="600"
                color="$color"
                numberOfLines={1}
                flexShrink={1}
              >
                {club.club_name}
              </Text>
              {verified ? <MaterialIcons name="verified" size={16} color={accent} /> : null}
            </XStack>
            {meta ? (
              <Text fontSize={13} lineHeight={20} color="$muted" numberOfLines={1}>
                {meta}
              </Text>
            ) : null}
          </YStack>
        </XStack>
        <XStack
          testID="club-recommendation-join"
          role="button"
          aria-label={joined ? t('mweb.home.joinedClub') : t('mweb.home.joinClub')}
          aria-disabled={joined || busy}
          aria-busy={busy}
          tabIndex={0}
          hitSlop={4}
          onPress={() => {
            if (!joined && !busy) follow(club.id);
          }}
          height={40}
          alignItems="center"
          borderRadius={999}
          paddingHorizontal={16}
          backgroundColor="$soft"
          opacity={busy ? 0.6 : 1}
          pressStyle={PRESS_STYLE.control}
        >
          <Text fontSize={14} fontWeight="600" color={joined ? '$muted' : '$accent'}>
            {joined ? t('mweb.home.joinedClub') : t('mweb.home.joinClub')}
          </Text>
        </XStack>
      </XStack>
    </HomeSection>
  );
}
