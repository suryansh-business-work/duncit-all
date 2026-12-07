import { useMemo, useState } from 'react';
import type { BookingCopy } from '../copy';
import { MEETING_SLOTS, type MeetingKind, type MeetingSlot } from '../operations';
import { groupSlotsByDay, isSlotFree, visibleDay } from '../slots';
import { useGqlQuery } from './useGqlQuery';

/**
 * A day, then a time on it — the onboarding team's open 30-minute slots, the
 * same ones the apps offer. Continue hands on the picked time only while it is
 * still free.
 */
export function useSlotPicker(graphqlUrl: string, kind: MeetingKind, value: string, copy: BookingCopy, onPick: (startAt: string) => void) {
  const query = useGqlQuery<{ meetingSlots: MeetingSlot[] }>(graphqlUrl, MEETING_SLOTS, { kind }, true, copy.loadFailed);
  const days = useMemo(() => groupSlotsByDay(query.data?.meetingSlots ?? []), [query.data]);
  const [dayKey, setDayKey] = useState<string | null>(null);
  const [picked, setPicked] = useState(value);
  const [error, setError] = useState<string | null>(null);

  return {
    query,
    days,
    day: visibleDay(days, dayKey),
    picked,
    error,
    pickDay: (key: string) => {
      setDayKey(key);
      setError(null);
    },
    pickSlot: (startAt: string) => {
      setPicked(startAt);
      setError(null);
    },
    submit: () => {
      if (isSlotFree(days, picked)) onPick(picked);
      else setError(copy.pickSlot);
    },
  };
}
