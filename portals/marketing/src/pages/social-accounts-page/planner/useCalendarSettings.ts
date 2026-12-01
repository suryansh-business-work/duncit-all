import { useQuery } from '@apollo/client/react';
import { SOCIAL_CALENDAR_SETTINGS, type CalendarSettings } from './queries';

/** The server's default target, for the moment before the settings have loaded. */
const DEFAULT_MIN_SCORE = 70;
const NO_LABELS: string[] = [];
const NO_GROUPS: CalendarSettings['hashtag_groups'] = [];

/** What the calendar and the composer need of the calendar's settings; the page works without them until they load. */
export function useCalendarSettings() {
  const { data, error } = useQuery<{ socialCalendarSettings: CalendarSettings }>(SOCIAL_CALENDAR_SETTINGS);
  const settings = data?.socialCalendarSettings;
  return {
    settings,
    error,
    minScore: settings?.quality_min_score ?? DEFAULT_MIN_SCORE,
    labels: settings?.labels ?? NO_LABELS,
    hashtagGroups: settings?.hashtag_groups ?? NO_GROUPS,
  };
}
