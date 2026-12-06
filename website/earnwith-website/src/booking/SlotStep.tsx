import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type { BookingCopy } from './copy';
import { LoadState } from './LoadState';
import { MEETING_SLOTS, type MeetingKind, type MeetingSlot } from './operations';
import { groupSlotsByDay } from './slots';
import { CHOICE, ERROR, PRIMARY_BUTTON } from './ui';
import { useGqlQuery } from './useGqlQuery';

interface Props {
  graphqlUrl: string;
  kind: MeetingKind;
  value: string;
  /** Shown above the grid when the last pick was taken by someone else meanwhile. */
  notice: string | null;
  onPick: (startAt: string) => void;
  copy: BookingCopy;
}

/** A day, then a time on it — the onboarding team's open 30-minute slots, the same ones the apps offer. */
export function SlotStep({ graphqlUrl, kind, value, notice, onPick, copy }: Readonly<Props>) {
  const query = useGqlQuery<{ meetingSlots: MeetingSlot[] }>(graphqlUrl, MEETING_SLOTS, { kind }, true, copy.loadFailed);
  const days = useMemo(() => groupSlotsByDay(query.data?.meetingSlots ?? []), [query.data]);
  const [dayKey, setDayKey] = useState<string | null>(null);
  const [picked, setPicked] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const day = days.find((d) => d.key === dayKey) ?? days.find((d) => d.open) ?? null;

  if (query.loading || query.error) {
    return <LoadState loading={query.loading} error={query.error} onRetry={query.reload} loadingLabel={copy.loading} retryLabel={copy.retry} />;
  }
  if (!day) return <p className="rounded-2xl border border-line bg-surface p-4 text-ink-soft">{copy.noSlots}</p>;

  const submit = () => {
    const free = days.some((d) => d.slots.some((slot) => slot.start_at === picked && slot.available));
    if (free) onPick(picked);
    else setError(copy.pickSlot);
  };

  return (
    <div className="grid gap-5">
      {notice ? (
        <p role="alert" className="rounded-2xl bg-primary-light p-3 text-sm font-semibold text-ink">
          {notice}
        </p>
      ) : null}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={copy.slotHeading}>
        {days.map((d) => (
          <button
            key={d.key}
            type="button"
            className={`${CHOICE} shrink-0`}
            aria-pressed={d.key === day.key}
            disabled={!d.open}
            onClick={() => {
              setDayKey(d.key);
              setError(null);
            }}
          >
            {d.label}
          </button>
        ))}
      </div>
      <motion.div
        key={day.key}
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        role="group"
        aria-label={day.label}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        {day.slots.map((slot) => (
          <button
            key={slot.start_at}
            type="button"
            className={`${CHOICE} text-center`}
            aria-pressed={slot.start_at === picked}
            disabled={!slot.available}
            onClick={() => {
              setPicked(slot.start_at);
              setError(null);
            }}
          >
            {slot.label}
          </button>
        ))}
      </motion.div>
      {error ? (
        <p role="alert" className={ERROR}>
          {error}
        </p>
      ) : null}
      <div>
        <button type="button" className={PRIMARY_BUTTON} onClick={submit}>
          {copy.continue}
          <i className="fa-solid fa-arrow-right" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
