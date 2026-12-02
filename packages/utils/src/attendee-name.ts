/**
 * How a member is named in a club's WhatsApp attendee list: the three choices
 * mWeb and the native app offer, in the order they show them, with the label
 * key each one reads. The server keeps the same three (clubWa.constants.ts)
 * and names a member who never chose by their first name.
 */
export const ATTENDEE_NAME_DISPLAYS = ['FIRST_NAME', 'FULL_NAME', 'ANONYMOUS'] as const;
export type AttendeeNameDisplayChoice = (typeof ATTENDEE_NAME_DISPLAYS)[number];

export const DEFAULT_ATTENDEE_NAME_DISPLAY: AttendeeNameDisplayChoice = 'FIRST_NAME';

export const ATTENDEE_NAME_LABEL_KEY: Readonly<Record<AttendeeNameDisplayChoice, string>> = {
  FIRST_NAME: 'mweb.account.attendeeName.FIRST_NAME',
  FULL_NAME: 'mweb.account.attendeeName.FULL_NAME',
  ANONYMOUS: 'mweb.account.attendeeName.ANONYMOUS',
};

/** A stored value, or the default when it is missing or unknown. */
export const attendeeNameDisplayOf = (value: string | null | undefined): AttendeeNameDisplayChoice =>
  ATTENDEE_NAME_DISPLAYS.find((choice) => choice === value) ?? DEFAULT_ATTENDEE_NAME_DISPLAY;
