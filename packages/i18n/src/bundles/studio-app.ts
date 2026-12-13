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
      // The dashboard redesign: one line under the greeting, the earnings card
      // with its period picker, and a hint under every key number.
      lead: 'Your earnings and key numbers for the dates you pick.',
      details: 'More details',
      keyNumbers: 'Key numbers',
      period: {
        label: 'Show dates',
        range: '{from} – {to}',
        change: 'Change dates',
        customTitle: 'Pick your dates',
        customHint: 'Up to one year (366 days), ending today at the latest.',
        cancel: 'Cancel',
        apply: 'Apply',
      },
      earnings: {
        title: 'Earnings',
        captionVenue: 'Your share of pods held at this venue in these dates.',
        captionHost: 'What you earned from pods you hosted in these dates.',
        captionClub: 'Your club admin share of pods held in these dates.',
        captionBrand: 'Sales after Duncit’s commission, from orders in these dates.',
        infoVenue: 'Counts approved payouts for pods dated in this period, at this venue. Pods still waiting for payout approval are not counted yet.',
        infoHost: 'Counts approved payouts for pods you hosted that are dated in this period. Pods still waiting for payout approval are not counted yet.',
        infoClub: 'Counts approved club admin payouts for pods dated in this period. Pods still waiting for payout approval are not counted yet.',
        infoBrand: 'Your product sales from orders placed in this period, less Duncit’s commission. Cancelled, failed and returned orders are left out.',
        empty: 'No earnings in these dates yet.',
        failed: 'We couldn’t load your earnings.',
        retry: 'Try again',
        loading: 'Loading your earnings',
      },
      venue: {
        notLive: 'Your venue is not live yet. Hosts can book it once Duncit approves it.',
        pods: 'Pods held',
        podsHint: 'Pods here with approved payouts in these dates',
        requests: 'Requests',
        requestsHint: 'Booking requests waiting for your reply',
        booked: 'Booked slots',
        bookedHint: 'Upcoming slots hosts have booked',
        bookedValue: 'Booked value',
        bookedValueHint: 'What those upcoming bookings will earn you',
      },
      host: {
        pods: 'Pods hosted',
        podsHint: 'Your pods with approved payouts in these dates',
        upcoming: 'Upcoming',
        upcomingHint: 'Your pods still to come',
        pending: 'Waiting payout',
        pendingHint: 'Earned, not approved for payout yet',
        wallet: 'Wallet',
        walletHint: 'What you can withdraw now',
      },
      club: {
        pods: 'Pods',
        podsHint: 'Pods in your clubs in these dates',
        bookings: 'Bookings',
        bookingsHint: 'People who joined your pods in these dates',
        fill: 'Seats filled',
        fillHint: 'Share of seats taken across those pods',
        followers: 'New followers',
        followersHint: 'People who followed your clubs in these dates',
      },
      brand: {
        orders: 'Orders',
        ordersHint: 'Orders placed in these dates',
        items: 'Items sold',
        itemsHint: 'Products sold in those orders',
        gross: 'Sales',
        grossHint: 'Before Duncit’s commission',
        stock: 'In stock',
        stockHint: 'Products you can sell right now',
      },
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
