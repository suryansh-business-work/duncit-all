import type { NestedCatalogue } from '../catalogue';

/** CRM home › Your recent activity: the card on the CRM portal's home and the Duncit CRM app's Home tab. */
export const CRM_MY_ACTIVITY_BUNDLE: NestedCatalogue = {
  crmMyActivity: {
    title: 'Your recent activity',
    subtitle: 'The calls you placed, the lead stages you moved and the manual logs you wrote.',
    periodLabel: 'Activity period',
    period: {
      today: 'Today',
      date: 'Date',
      month: 'Month',
      last3Months: 'Last 3 months',
      year: 'Year',
      custom: 'Custom',
    },
    previous: 'Previous',
    next: 'Next',
    from: 'From',
    to: 'To',
    pickBoth: 'Pick a From and a To day to see your activity.',
    loadFailed: 'Your activity could not be loaded.',
    retry: 'Retry',
    empty: 'No activity in this period yet.',
    tile: {
      calls: 'Calls made',
      callsHint: 'to {count} different people',
      status_changes: 'Lead status changes',
      statusChangesHint: 'leads moved to another stage',
      manual_logs: 'Manual logs',
      manualLogsHint: '{added} added · {edited} edited · {deleted} deleted',
    },
    breakdown: {
      day: 'Day by day',
      month: 'Month by month',
    },
    column: {
      day: 'Day',
      month: 'Month',
      calls: 'Calls',
      status_changes: 'Status changes',
      manual_logs: 'Manual logs',
    },
  },
};
