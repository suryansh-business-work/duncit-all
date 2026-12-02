import type { NestedCatalogue } from '../catalogue';

/**
 * The Agents console (agents.duncit.com): Duncit's bots and automations. Its
 * first bot is the club WhatsApp automation: how every club's runs, what
 * waits and fails, and the messages it sent. The sidebar entries live under
 * `shell.nav.*` like every other console's.
 */
export const AGENTS_BUNDLE: NestedCatalogue = {
  agents: {
    clubWhatsapp: {
      title: 'Club WhatsApp automation',
      hint: 'How every club’s WhatsApp automation runs right now. Change a club in its own WhatsApp tab in the Clubs console.',
      refresh: 'Refresh',
      stopped: 'Every club’s automation is stopped by an administrator. Happenings wait until it is restarted.',
      stoppedReason: 'Reason: {reason}',
      running: 'The automation is running.',
      clubsEnabled: 'Clubs running',
      clubsPaused: 'Clubs paused',
      groups: 'Groups',
      pending: 'Waiting',
      failed: 'Failed',
      suppressed: 'Held back as repeats',
      sent24h: 'Sent in 24 hours',
      failed24h: 'Failed in 24 hours',
      clubsTitle: 'Clubs',
      none: 'No club runs WhatsApp automation yet.',
      col: {
        club: 'Club',
        state: 'State',
        groups: 'Groups',
        pending: 'Waiting',
        failed: 'Failed',
        suppressed: 'Held back',
        sent24h: 'Sent (24 h)',
        failed24h: 'Failed (24 h)',
        lastSent: 'Last post',
      },
      state: {
        on: 'On',
        paused: 'Paused',
        off: 'Off',
      },
    },
    messages: {
      title: 'Messages',
      hint: 'Every WhatsApp message the club automation and the people behind it sent, newest first, with its provider and why one failed.',
      empty: 'No message yet.',
      col: {
        when: 'When',
        provider: 'Provider',
        to: 'To',
        text: 'Message',
        trigger: 'Happening',
        by: 'By',
        status: 'Status',
        reason: 'Reason',
      },
    },
  },
};
