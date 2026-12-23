import type { NestedCatalogue } from '../catalogue';

/**
 * Everything @duncit/user-context renders — the portal login screen, the
 * maintenance / under-development gates, and the dialog shown when a signed-in
 * account's data will not load.
 *
 * Its own namespace, not a surface's, for the usual reason (rule 40): the gate
 * and the failure dialog render in mWeb AND in all seventeen portals, so a copy
 * in each bundle would be two hand-kept sets of the same sentences. mWeb and
 * the shell both layer this namespace over their own.
 */
export const SESSION_BUNDLE: NestedCatalogue = {
  session: {
    /** The shared portal login screen. */
    login: {
      heading: 'Log in',
      email: 'e-mail address',
      password: 'password',
      emailInvalid: 'Enter a valid e-mail address',
      emailRequired: 'E-mail address is required',
      passwordRequired: 'Password is required',
      togglePassword: 'Toggle password visibility',
      submit: 'Sign in',
      forgotPassword: 'Forgot password?',
      forgotPasswordHint: 'Contact your administrator to reset your password.',
      authorizedOnly:
        'Authorized personnel only. Sign in with your Duncit credentials to access the operations portal.',
      privacyPolicy: 'Privacy Policy',
      termsOfUse: 'Terms of Use',
      otherPortals: 'Other portals',
      supportPrefix: 'Trouble signing in? Email',
      supportSuffix: 'and our team will help you get back in.',
      switchToLight: 'Switch to light',
      switchToDark: 'Switch to dark',
      toggleColorMode: 'Toggle colour mode',
    },
    /** The "jump to another console" dialog behind the login card. */
    portals: {
      title: 'Other portals',
      subtitle: 'One Duncit account — jump to any console below.',
      search: 'Search portals…',
      all: 'All',
      noMatch: 'No portals match “{query}”.',
      // The launcher's category filter.
      categories: {
        contentAi: 'Content & AI',
        growth: 'Growth',
        operations: 'Operations',
        partners: 'Partners',
        people: 'People',
      },
      // One line per console, saying what it is for. The console NAMES are
      // brand marks and stay as they are; these sentences are not.
      descriptions: {
        admin: 'Platform administration — users, catalog and access control.',
        ads: 'Advertising creatives and campaign delivery.',
        ai: 'Models, prompts and AI tooling.',
        challenge: 'Create and manage challenges across categories.',
        crm: 'Leads, contacts and customer conversations.',
        developers: 'API keys and venue APIs — slots, availability and bookings.',
        employee: 'Profile, payslips and self-service requests.',
        finance: 'Payments, payouts, invoices and reconciliation.',
        hr: 'Directory, leave and HR operations.',
        legal: 'Policies, agreements and compliance records.',
        marketing: 'Campaigns, notifications and audiences.',
        onboarding: 'Welcome, verify and activate new members and partners.',
        partners: 'Host and venue onboarding and management.',
        products: 'Catalog, inventory and product roadmap.',
        regionalClubAdmin: 'Your region — its Club Admins, and everything under them.',
        venues: 'Every venue on Duncit, from a new application to a live space.',
        clubs: 'Every club on Duncit — its admins, its pods and its content.',
        clubAdmins: 'Every club admin on Duncit, and the clubs they run.',
        hosts: 'Every host on Duncit, from a new application to a host running pods.',
        pods: 'Every pod on Duncit — upcoming, running, and already settled.',
        communications: 'Email, SMS, WhatsApp and push messages to members.',
        logs: 'Server, app and console logs in one place.',
        analytics: 'Bookings, revenue and growth across Duncit.',
        ecommPortal: 'The Duncit Pet Store — listings, orders, returns and customers.',
        localization: 'Languages and every string across Duncit, translated with AI.',
        targets: 'The goals each team is working towards, and how close they are.',
        gigJobs: 'Every gig, freelancer and category behind Gig Jobs, moderated in one place.',
        mcp: 'Connect Claude, ChatGPT or Gemini to Duncit and see every tool call.',
        loyalty: 'Duncit Coin, virtual gift cards and printed gift cards, in one place.',
        tests: 'Unit, E2E, stress, regression and manual testing, with one confidence score.',
        intel: 'Internal business intelligence: chat with company knowledge and live data, with cited sources.',
        uploads: 'Every file uploaded on Duncit — ImageKit and the VPS store — with its AI audit and history.',
        workflows: 'Duncit workflows, in one place.',
        agents: 'Duncit bots and automations, in one place.',
        engagement: 'Duncit engagement, in one place.',
        learning: 'Duncit learning, in one place.',
        support: 'Tickets, live chat and customer support.',
        tech: 'Environment, feature flags and platform config.',
        websiteApp: 'Site content, careers, newsroom and blog.',
      },
    },
    /** The right-hand promo card. */
    promo: {
      by: 'By {brand}',
      explore: 'Explore',
    },
    /** The two whole-screen gates a portal can be switched into from admin. */
    portalMode: {
      thisService: 'This service',
      maintenanceTitle: 'We’ll be back soon',
      maintenanceBody:
        '{app} is temporarily down for maintenance. Please check back in a little while.',
      developmentTitle: 'Under development',
      developmentBody: '{app} is being built and isn’t available yet. It will go live soon.',
    },
    /** Signed in, but the account payload never arrived. */
    notLoaded: {
      title: 'User data not loaded',
      body: 'Please reload the application so your latest account data can load correctly.',
      signOutHint:
        'If reloading does not help, sign out — this clears any stale session and lets you log back in.',
      logout: 'Logout',
      reload: 'Reload Application',
    },
  },
};
