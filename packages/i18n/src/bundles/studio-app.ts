import type { NestedCatalogue } from '../catalogue';

/**
 * The studio apps' own copy (app/studio-app): Venue Studio, Host Studio, Club
 * Admin Studio, Brand Studio and Gig Jobs are one Expo project built five
 * ways. Their screens are the member app's, so those words stay under
 * `mweb.*` / `studioMenu.*` / `gigJobs.*`; only what the app adds around them
 * — tabs, the access gate, the header, the dashboard and the account tab —
 * lives here, with each app's own name and gate under `studioApp.apps.<id>`.
 * Venue Studio builds up to 1.0.92 read the same words from `venueApp.*`.
 */
export const STUDIO_APP_BUNDLE: NestedCatalogue = {
  studioApp: {
    tabs: {
      dashboard: 'Dashboard',
      studio: 'Studio',
      account: 'Account',
    },
    // The picture slider across the top of the sign-in screen.
    login: {
      pause: 'Pause the pictures',
      play: 'Play the pictures',
      slide: 'Picture {n} of {total}',
    },
    gate: {
      signedInAs: 'Signed in as {name}',
      signOut: 'Sign out',
      errorBody: 'Check your connection and try again.',
      retry: 'Try again',
      checking: 'Checking your account…',
      errorTitle: 'We couldn’t load your account',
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
      highlights: 'At a glance',
      pods: 'Pods',
      upcoming: 'Upcoming',
      paid: 'Paid pods',
      clubs: 'Clubs',
      bookings: 'Bookings',
      attendees: 'Attendees',
      products: 'Products',
      inStock: 'In stock',
      gigsLead: 'Find paid gigs near you, or post one and hear from people who can do it.',
    },
    account: {
      title: 'Account',
      profile: 'Profile settings',
      help: 'Help & support',
      version: 'Version {version}',
      signOut: 'Sign out',
    },
    apps: {
      venue: {
        name: 'Venue Studio',
        noAccessTitle: 'No venue on this account',
        noAccessBody: 'Venue Studio is for venue owners. Register your venue and, once it is approved, manage it here.',
        cta: 'Register your venue',
      },
      host: {
        name: 'Host Studio',
        noAccessTitle: 'You’re not a host yet',
        noAccessBody: 'Host Studio is for Duncit hosts. Apply to host and, once you are approved, run your pods here.',
        cta: 'Become a host',
      },
      club: {
        name: 'Club Admin Studio',
        noAccessTitle: 'You don’t run a club yet',
        noAccessBody: 'Club Admin Studio is for club admins. Apply to run a club and, once you are approved, manage it here.',
        cta: 'Become a club admin',
      },
      brand: {
        name: 'Brand Studio',
        noAccessTitle: 'No brand on this account',
        noAccessBody: 'Brand Studio is for Duncit brand partners. See how to partner with Duncit and, once you are approved, manage your brand here.',
        cta: 'Partner with Duncit',
      },
      gig: {
        name: 'Gig Jobs',
        noAccessTitle: 'Gig Jobs',
        noAccessBody: 'Find paid gigs near you, or post one.',
        cta: 'Open Gig Jobs',
      },
    },
  },
};
