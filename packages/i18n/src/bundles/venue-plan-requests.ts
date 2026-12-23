import type { NestedCatalogue } from '../catalogue';

/**
 * Venues console → Plan requests: every venue that asked to buy a paid plan
 * with "Contact for purchase" on duncit.com/solutions/plans, and where the
 * venues team has taken each one. The plan names are the shared
 * `venuePlans.plans.<KEY>.name`, so the console and the website never differ.
 */
export const VENUE_PLAN_REQUESTS_BUNDLE: NestedCatalogue = {
  venuePlanRequests: {
    console: {
      pageTitle: 'Plan requests',
      pageSubtitle: 'Venues that asked to buy a plan with Contact for purchase on duncit.com, and where the team has taken each one.',
      tabs: {
        requests: 'Requests',
        slack: 'Slack alerts',
      },
      slackIntro: 'Choose the Slack channel that hears about each new plan request.',
      total: 'All requests',
      search: 'Search name, email or mobile',
      empty: 'No venue has asked to buy a plan yet.',
      columns: {
        created: 'Received',
        plan: 'Plan',
        name: 'Name',
        email: 'Email',
        phone: 'Mobile',
        description: 'Message',
        status: 'Status',
        note: 'Team note',
        actions: 'Actions',
      },
      statuses: {
        NEW: 'New',
        CONTACTED: 'Contacted',
        CONVERTED: 'Bought a plan',
        NOT_INTERESTED: 'Not interested',
      },
      update: 'Update',
      updateLabel: 'Update the request from {name}',
      saved: 'Request updated',
      dialog: {
        title: 'Update the request from {name}',
        status: 'Status',
        note: 'Team note',
        noteHint: 'Only the venues team sees this. Up to {max} characters.',
        noteMax: 'Keep the note under {max} characters.',
      },
    },
  },
};
