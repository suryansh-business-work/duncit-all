import { useMemo, useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AttendeesSection, buildAttendeePeople } from '@/components/details/PodSections';
import { PodMetaRow } from '@/components/details/PodMetaRow';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { PodPerson } from '@/hooks/useDetails';
import { useTranslation } from '@/hooks/useTranslation';
import { ClubFriendsDialog } from './ClubFriendsDialog';

interface Props {
  locality?: string | null;
  venueCount: number;
  /** Every distinct attendee of the club's pods. */
  memberIds: string[];
  /** Their public profiles, as far as they loaded. */
  members: PodPerson[];
  /** The members the viewer follows — a subset of `memberIds`. */
  friendIds: string[];
  onOpenProfile: (userId: string) => void;
}

/** Where the club meets and who is in it, on one card. mWeb twin: ClubInfoCard. */
export function ClubInfoCard({
  locality,
  venueCount,
  memberIds,
  members,
  friendIds,
  onOpenProfile,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [friendsOpen, setFriendsOpen] = useState(false);
  const people = useMemo(() => buildAttendeePeople(members, memberIds, []), [members, memberIds]);
  const friends = people.filter((person) => friendIds.includes(person.user_id));
  const hasPlace = !!locality || venueCount > 0;
  const hasPeople = memberIds.length > 0;
  if (!hasPlace && !hasPeople) return null;

  return (
    <SurfaceCard gap={16} testID="club-info-card">
      {hasPlace ? (
        <PodMetaRow icon="place" testID="club-info-place">
          {locality ? (
            <Text
              testID="club-summary-header-locality"
              fontSize={15}
              fontWeight="700"
              color="$color"
            >
              {locality}
            </Text>
          ) : null}
          {venueCount > 0 ? (
            <Text fontSize={14} color="$muted">
              {t('mweb.clubDetails.meetsAt', { count: venueCount })}
            </Text>
          ) : null}
        </PodMetaRow>
      ) : null}
      {hasPlace && hasPeople ? (
        <YStack borderTopWidth={1} borderStyle="dashed" borderColor="$borderColor" />
      ) : null}
      {hasPeople ? (
        <PodMetaRow icon="groups" testID="club-info-people">
          <YStack testID="club-members" gap={8} alignItems="flex-start">
            <XStack alignItems="center" gap={8} flexWrap="wrap">
              <Text fontSize={15} fontWeight="700" color="$color">
                {t('mweb.clubDetails.members', { count: memberIds.length })}
              </Text>
              {friends.length > 0 ? (
                <XStack
                  testID="club-friends-view-all"
                  role="button"
                  tabIndex={0}
                  onPress={() => setFriendsOpen(true)}
                  hitSlop={12}
                  pressStyle={PRESS_STYLE.inline}
                >
                  <Text fontSize={14} fontWeight="600" color="$accent">
                    {t('mweb.clubDetails.friends', { count: friends.length })}
                  </Text>
                </XStack>
              ) : null}
            </XStack>
            <AttendeesSection people={people} onOpenProfile={onOpenProfile} />
          </YStack>
        </PodMetaRow>
      ) : null}
      <ClubFriendsDialog
        open={friendsOpen}
        friends={friends}
        onClose={() => setFriendsOpen(false)}
        onOpenProfile={onOpenProfile}
      />
    </SurfaceCard>
  );
}
