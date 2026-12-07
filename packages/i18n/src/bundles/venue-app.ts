import type { NestedCatalogue } from '../catalogue';

/**
 * The Venue Studio app's own copy (app/venue-app). Its screens are the member
 * app's, so their words stay under `mweb.*` / `studioMenu.*`; only what the
 * app adds around them — its tabs, the venue-owner gate, the venue picker, the
 * simple dashboard and the account tab — lives here.
 */
export const VENUE_APP_BUNDLE: NestedCatalogue = {
  venueApp: {
    tabs: {
      dashboard: 'Dashboard',
      studio: 'Studio',
      account: 'Account',
    },
    gate: {
      checking: 'Checking your venues…',
      noVenueTitle: 'No venue on this account',
      noVenueBody:
        'Venue Studio is for venue owners. Register your venue and, once it is approved, manage it here.',
      register: 'Register your venue',
      signedInAs: 'Signed in as {name}',
      signOut: 'Sign out',
      errorTitle: 'We couldn’t load your venues',
      errorBody: 'Check your connection and try again.',
      retry: 'Try again',
    },
    picker: {
      heading: 'Choose a venue',
      current: 'Venue: {name}',
      close: 'Close',
    },
    dashboard: {
      greeting: 'Hello, {name}',
      greetingNoName: 'Hello',
      attention: 'Needs your attention',
      attentionNone: 'You’re all caught up.',
      quickActions: 'Quick actions',
      fullDashboard: 'Full dashboard',
      allOptions: 'All options',
      open: 'Open',
    },
    account: {
      title: 'Account',
      profile: 'Profile settings',
      help: 'Help & support',
      version: 'Version {version}',
      signOut: 'Sign out',
    },
  },
};
