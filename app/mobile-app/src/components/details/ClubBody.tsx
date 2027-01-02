import { useMemo } from 'react';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { ClubInfoCard } from '@/components/details/club/ClubInfoCard';
import { ClubSegments } from '@/components/details/club/ClubSegments';
import { ClubMeetupVenuesSection } from '@/components/details/club/ClubMeetupVenuesSection';
import { ClubRatingSection } from '@/components/details/club/ClubRatingSection';
import { ClubSocialLinks } from '@/components/details/club/ClubSocialLinks';
import { ClubStoriesRail } from '@/components/details/club/ClubStoriesRail';
import { ClubSummary } from '@/components/details/club/ClubSummary';
import type { ClubDetail, ClubPod, PodPerson } from '@/hooks/useDetails';
import { useTranslation } from '@/hooks/useTranslation';
import { pickPodMoments } from '@/utils/club-detail';
import { isClubAdminOf } from '@duncit/utils';
import { useMeStore } from '@/stores/me.store';
import { Reveal } from '@/animations/Reveal';

/** The club-details body — summary, the place-and-people card, stories, the
 * underline tabs, where the club meets, its chats and ratings. Joining lives in
 * the screen's bottom bar. mWeb twin: ClubDetailsPage's body, section for
 * section. */
export function ClubBody({
  club,
  pods,
  members,
  followingUserIds,
  categoryCrumbs,
  onOpenPod,
  onOpenMember,
  onOpenVenue,
}: Readonly<{
  club: ClubDetail;
  pods: ClubPod[];
  members: PodPerson[];
  followingUserIds: string[];
  categoryCrumbs: readonly string[];
  onOpenPod: (pod: ClubPod) => void;
  onOpenMember: (userId: string) => void;
  onOpenVenue: (venueId: string) => void;
}>) {
  const { t } = useTranslation();
  const viewerId = useMeStore((s) => s.data?.me?.user_id);
  const moments = useMemo(() => pickPodMoments(pods, 12), [pods]);

  const memberIds = useMemo(
    () => Array.from(new Set(pods.flatMap((pod) => pod.pod_attendees))),
    [pods],
  );
  const friendIds = useMemo(
    () => memberIds.filter((id) => followingUserIds.includes(id)),
    [memberIds, followingUserIds],
  );
  // A club story speaks for the club, so only its admins may post one. The
  // server refuses everyone else either way; this decides whether the Add tile
  // is drawn at all. Shared with mWeb so they cannot answer it differently.
  const canPostStory = isClubAdminOf(club.club_admins, viewerId);

  return (
    <YStack paddingVertical={16} paddingHorizontal={spacing.screen} gap={24}>
      <Reveal enter={0}>
        <ClubSummary club={club} categoryCrumbs={categoryCrumbs} />
      </Reveal>
      {/* The rest rises as one block: a section with nothing to say adds no gap in it. */}
      <Reveal enter={1}>
        <YStack gap={24}>
          <ClubInfoCard
            locality={club.locality}
            venueCount={club.matched_venues.length}
            memberIds={memberIds}
            members={members}
            friendIds={friendIds}
            onOpenProfile={onOpenMember}
          />
          {/* Ephemeral 24h club stories + the "Add" tile, as on mWeb. */}
          <ClubStoriesRail clubId={club.id} clubName={club.club_name} canPost={canPostStory} />
          <ClubSegments
            club={club}
            pods={pods}
            moments={moments}
            onOpenPod={onOpenPod}
            onOpenHost={onOpenMember}
          />
          <ClubMeetupVenuesSection venues={club.matched_venues} onOpenVenue={onOpenVenue} />
          <ClubSocialLinks club={club} title={t('mweb.clubDetails.connect')} />
          <ClubRatingSection
            clubId={club.id}
            rating={club.rating ?? 0}
            ratingsCount={club.ratings_count ?? 0}
          />
        </YStack>
      </Reveal>
    </YStack>
  );
}
