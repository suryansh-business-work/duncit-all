/**
 * Weekday and month names in the reader's language, from Intl — so no name is
 * written here. Weekdays are numbered as the API numbers them: 0 = Sunday.
 */
export const weekdayNames = (locale: string): string[] => {
  const format = new Intl.DateTimeFormat(locale, { weekday: 'long' });
  // 1 January 2023 was a Sunday.
  return Array.from({ length: 7 }, (_, day) => format.format(new Date(2023, 0, 1 + day)));
};

/** Month names, January first: index + 1 is the API's month number. */
export const monthNames = (locale: string): string[] => {
  const format = new Intl.DateTimeFormat(locale, { month: 'long' });
  return Array.from({ length: 12 }, (_, month) => format.format(new Date(2023, month, 1)));
};
