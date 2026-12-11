import type { NestedCatalogue } from '../catalogue';

/**
 * @duncit/ui's own copy — the handful of words its shared components supply
 * when a caller names none.
 *
 * A namespace of its own rather than a surface's, for the usual reason (rule
 * 40): these components render in mWeb AND in every portal, so a copy in each
 * bundle would be two hand-kept sets of the same words.
 */
export const UI_BUNDLE: NestedCatalogue = {
  ui: {
    /** Detail-page header. */
    backHeader: {
      back: 'Back',
    },
    /** The loading / error / not-found trio every detail page renders. */
    queryGuard: {
      notFound: 'Not found.',
    },
    /**
     * The one spinner's words.
     *
     * Every portal and mWeb render `Loader` for a page still fetching, a
     * section refreshing in place, and the thin bar the shell shows while a
     * request is out — so what a screen reader announces is one row here
     * rather than one per surface (rule 40).
     */
    loader: {
      loading: 'Loading…',
    },
    /** The language switcher in mWeb's account page and the portal profile menu. */
    language: {
      label: 'Language',
    },
    /**
     * The Android / Apple / globe icons that say where an account uses Duncit
     * from: Admin's Users table and User Details, and the CRM's matched user.
     */
    platforms: {
      label: 'Platforms used',
      android: 'Android',
      ios: 'iOS',
      web: 'Web',
      used: '{platform}: used',
      notUsed: '{platform}: not used',
      none: 'None recorded yet',
    },
    /** The searchable MUI icon list on the Admin and Duncit Lite category forms. */
    iconPicker: {
      loading: 'Loading icons…',
      loadFailed: 'The icon list could not load. You can still type an icon name.',
      selected: 'Material icon: {name}',
    },
    /**
     * The money waterfall for one pod, line by line. Staff read it in the
     * portals and the host reads the same shape on their own share, so it is
     * one set of words rather than two.
     */
    waterfall: {
      customerPaid: 'Customer Paid',
      duncitRevenue: 'Duncit revenue',
      gst: '− GST ({pct}%)',
      hostReceives: 'Host receives',
      hostSecondary: 'remainder − {pct}% commission',
      platformFee: '− Platform Fee ({pct}%)',
      pool: 'Remaining Pool',
      venuePrice: 'Venue price',
      venueSecondary:
        'booked slot price − {pct}% commission → venue receives {receives}',
    },
    /** A pod's door attendance, as "N/M scanned". */
    attendance: {
      notScanned: 'Not scanned',
      notScannedHint: 'No ticket on this pod has been scanned yet',
      scannedHint: 'Seats scanned in at the door — a completed pod is settled on these',
      scannedCount: '{attended}/{booked} scanned',
    },
    /** A pod’s occupancy: seats held, and the bookings holding them. */
    podSeats: {
      bookings: { one: '{count} booking', other: '{count} bookings' },
      hint: '{seats} seats held by {bookings} bookings — one seat each.',
      hintMulti:
        '{seats} seats held by {bookings} bookings — {extra} of them are extra seats bought on a single booking.',
    },
    /** A member's pod history, as a branching timeline. */
    timeline: {
      inProgress: 'In progress',
    },
    /** Shown when the AI + rules preflight blocks publishing. */
    moderation: {
      title: 'Fix these before publishing',
      description:
        'Our AI check found content that breaks the community guidelines, so it was not saved. Fix the items below and try again.',
    },
    /**
     * Left/right arrow buttons layered over a sideways-scrolling card row —
     * one namespace since the same rail renders on mWeb, every portal and the
     * native app (rule 27/40).
     */
    /** The searchable master list down the left of a console page. */
    sidebarList: {
      activeOnly: 'Active only',
      anyStatus: 'Any status',
      listOrder: 'List order',
      mostUsed: 'Most used',
      nameAZ: 'Name A–Z',
      nameZA: 'Name Z–A',
      nothingMatchesSearch: 'Nothing matches “{needle}”.',
      nothingMatchesTheFilters: 'Nothing matches the filters above.',
      recentlyUpdated: 'Recently updated',
      showingOfTotal: '{shown} of {total}',
      sort: 'Sort',
      status: 'Status',
      switchedOffOnly: 'Switched off only',
      totalCount: '{count} total',
    },
    /** A console's horizontal-bar breakdown, when the range holds nothing. */
    distributionCard: {
      empty: 'No data in this range.',
    },
    scrollRail: {
      previous: 'Scroll left',
      next: 'Scroll right',
    },
    /**
     * What a page shows in place of itself after it crashed — in mWeb and in
     * every portal, so one set of words. Never the error itself: the details
     * go to the Tech portal, the person gets a way forward.
     */
    errorBoundary: {
      title: 'Something went wrong',
      body: 'This part of Duncit ran into a problem. Try again, or tell us about it so we can fix it.',
      retry: 'Retry',
      report: 'Report an issue',
      reporting: 'Sending report…',
      reported: 'Thanks — the report reached our team.',
      reportFailed: 'The report could not be sent. Try again in a moment.',
      reference: 'Reference: {id}',
    },
    /**
     * The festive look Marketing → Occasions puts over mWeb: the control that
     * stops its animation (WCAG 2.2.2) and the close button on its greeting.
     */
    occasion: {
      pause: 'Pause the celebration',
      play: 'Play the celebration',
      dismiss: 'Dismiss greeting',
    },
    /**
     * The guide kit every portal explains its pages with: the intro block and
     * its steps, the help tooltip beside a heading and the first-run spotlight
     * tour's controls. One set of words, since the same components render in
     * all seventeen portals (rule 40).
     */
    guide: {
      helpTipLabel: 'More about this',
      howThisWorks: 'How this works',
      showSteps: 'Show steps',
      hideSteps: 'Hide steps',
      dismiss: 'Hide this note',
      startTour: 'Start tour',
      stepOf: 'Step {current} of {total}',
      back: 'Back',
      next: 'Next',
      done: 'Done',
      skip: 'Skip tour',
    },
    /**
     * Sidebar → Appearance: the mode and the colour theme. One set of words for
     * mWeb, the member app, the CRM app, the CRM portal and Admin → Branding.
     */
    appearance: {
      title: 'Appearance',
      mode: 'Mode',
      light: 'Light',
      dark: 'Dark',
      system: 'System',
      colourTheme: 'Colour theme',
      colourThemeHint: 'Buttons, highlights and the map follow it.',
      resetTo: 'Reset to {name}',
      lockedByOccasion: 'A festive look sets the mode right now.',
    },
    /**
     * Duncit's own social profiles, set in Marketing → Social Accounts →
     * Profile Links: the websites, the portal chrome, mWeb and the apps.
     */
    brandSocial: {
      title: 'Follow Duncit',
      followOn: 'Follow Duncit on {name}',
      opensInNewTab: '{name} (opens in a new tab)',
      platforms: {
        facebook: 'Facebook',
        instagram: 'Instagram',
        youtube: 'YouTube',
        threads: 'Threads',
        x: 'X',
        snapchat: 'Snapchat',
        linkedin: 'LinkedIn',
        whatsapp: 'WhatsApp',
        telegram: 'Telegram',
        pinterest: 'Pinterest',
      },
    },
    /** The colour themes' names, keyed by their `@duncit/auth-tokens` id. */
    colorTheme: {
      violet: 'Violet',
      duncitRed: 'Duncit Red',
      coral: 'Coral',
      saffron: 'Saffron',
      emerald: 'Emerald',
      teal: 'Teal',
      ocean: 'Ocean',
      indigo: 'Indigo',
      berry: 'Berry',
    },
  },
};
