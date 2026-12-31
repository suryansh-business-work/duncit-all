import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { attendeeSeatCount } from '@duncit/utils';

import { AttendeesDialog, type AttendeePerson } from '@/components/details/AttendeesDialog';
import { useTranslation } from '@/hooks/useTranslation';
import type { PodSpotFill } from '@/hooks/useDetails';

import { AttendeeAvatarGroup } from './AttendeeAvatarGroup';
import { buildSpotFillRows } from './attendeePeople';

/** Attendees — avatar group (hosts highlighted) opening the full-list dialog (3). */
export function AttendeesSection({
  people,
  expired,
  spotFills = [],
  seatsTaken,
  onOpenProfile,
}: Readonly<{
  people: AttendeePerson[];
  /** Occupancy from the server (people + the seats they bought beyond their own). */
  seatsTaken?: number;
  /** Past pods say "joined" instead of "going" — booked seats, not check-ins. */
  expired?: boolean;
  /** Filled Backout seats — old attendee struck through, filler named. */
  spotFills?: PodSpotFill[];
  onOpenProfile: (userId: string) => void;
}>) {
  const [open, setOpen] = useState(false);
  const { t } = useTranslation();
  // Seats, not faces: one person can be bringing three more, and the number
  // beside "of N spots" has to mean the same thing the capacity does.
  const going = seatsTaken ?? attendeeSeatCount(people);
  const fillRows = buildSpotFillRows(spotFills, t);
  return (
    <YStack gap={8}>
      {going === 0 ? (
        <Text fontSize={12} color="$muted">
          {t(expired ? 'mweb.podDetails.nobodyJoined' : 'mweb.podDetails.beFirstToJoin')}
        </Text>
      ) : (
        <AttendeeAvatarGroup people={people} going={going} onOpen={() => setOpen(true)} />
      )}
      {fillRows.length > 0 ? (
        <YStack gap={2}>
          {fillRows.map((fill) => (
            <Text key={fill.key} fontSize={12} color="$muted">
              <Text fontSize={12} color="$muted" textDecorationLine="line-through">
                {fill.old_name}
              </Text>
              {' · '}
              {fill.filled_by_label}
            </Text>
          ))}
        </YStack>
      ) : null}
      <AttendeesDialog
        open={open}
        people={people}
        spotFills={fillRows}
        seatCount={going}
        spotFilledTitle={t('mweb.podDetails.spotFilled')}
        onClose={() => setOpen(false)}
        onOpenProfile={(userId) => {
          setOpen(false);
          onOpenProfile(userId);
        }}
      />
    </YStack>
  );
}
