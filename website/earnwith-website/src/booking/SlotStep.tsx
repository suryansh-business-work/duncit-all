import { motion } from 'motion/react';
import { useSlotPicker, type SlotStepProps } from '@duncit/earn-meeting/react';
import { LoadState } from './LoadState';
import { CHOICE, ERROR, PRIMARY_BUTTON } from './ui';

/** A day, then a time on it — the onboarding team's open 30-minute slots, the same ones the apps offer. */
export function SlotStep({ graphqlUrl, kind, value, notice, onPick, copy }: Readonly<SlotStepProps>) {
  const { query, days, day, picked, error, pickDay, pickSlot, submit } = useSlotPicker(graphqlUrl, kind, value, copy, onPick);

  if (query.loading || query.error) {
    return <LoadState loading={query.loading} error={query.error} onRetry={query.reload} loadingLabel={copy.loading} retryLabel={copy.retry} />;
  }
  if (!day) return <p className="rounded-2xl border border-line bg-surface p-4 text-ink-soft">{copy.noSlots}</p>;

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
            onClick={() => pickDay(d.key)}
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
            onClick={() => pickSlot(slot.start_at)}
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
