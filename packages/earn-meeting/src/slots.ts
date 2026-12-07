import type { MeetingSlot } from './operations';

export interface SlotDay {
  key: string;
  label: string;
  slots: (MeetingSlot & { label: string })[];
  /** Whether any time that day is still free. */
  open: boolean;
}

/**
 * The server's slots grouped by the visitor's own calendar day, labelled in
 * their locale and time zone. No format string is written here: Intl picks
 * the day and time shapes the visitor's language uses.
 */
export function groupSlotsByDay(slots: readonly MeetingSlot[], locale?: string): SlotDay[] {
  const day = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short' });
  const days = new Map<string, SlotDay>();
  for (const slot of slots) {
    const at = new Date(slot.start_at);
    const key = at.toDateString();
    let entry = days.get(key);
    if (!entry) {
      entry = { key, label: day.format(at), slots: [], open: false };
      days.set(key, entry);
    }
    entry.slots.push({ ...slot, label: time.format(at) });
    entry.open ||= slot.available;
  }
  return [...days.values()];
}

/** Whether the picked start time is one of the slots still free (a taken or unknown one is not). */
export const isSlotFree = (days: readonly SlotDay[], startAt: string): boolean =>
  days.some((day) => day.slots.some((slot) => slot.start_at === startAt && slot.available));

/** The day to show first: the one the visitor chose, else the first with a free time, else none. */
export const visibleDay = (days: readonly SlotDay[], chosenKey: string | null): SlotDay | null =>
  days.find((day) => day.key === chosenKey) ?? days.find((day) => day.open) ?? null;

/** The slot's full date and time, for the confirmation. */
export const describeSlot = (startAt: string, locale?: string): string =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeStyle: 'short' }).format(new Date(startAt));
