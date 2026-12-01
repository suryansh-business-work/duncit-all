import type { NestedCatalogue } from '../catalogue';

/** The Marketing portal's bell: what happened, whether it makes a sound, and which kinds it tells of. */
export const MARKETING_ALERTS_BUNDLE: NestedCatalogue = {
  marketing: {
    alerts: {
      title: 'Notifications',
      open: 'Notifications',
      openUnread: 'Notifications, {count} new',
      empty: 'Nothing new in the last 7 days.',
      loading: 'Loading notifications',
      new: 'New',
      // One line for each kind; the person's own words sit under it.
      dm: 'Message from {who}',
      comment: 'Comment from {who}',
      aiHandover: 'AI auto-reply stopped in the chat with {who}',
      approval: 'Waiting for approval',
      postFailed: 'A post could not be published',
      postPublished: 'A post was published',
      postDeleted: 'A campaign post was deleted on {network}',
      accountTrouble: '{who} needs attention',
      adRequest: 'New ad request from {who}',
      someone: 'someone',
      onAccount: '{network} · {account}',
      attachment: 'Sent a file',
      // Arrival.
      arrived: '{title}: {text}',
      arrivedMany: '{count} new notifications',
      // Sound.
      soundOn: 'Sound is on',
      mutedUntil: 'Muted until {time}',
      muted: 'Muted',
      unmute: 'Unmute',
      muteHour: 'Mute for 1 hour',
      muteDay: 'Mute for 8 hours',
      muteAlways: 'Mute until I unmute',
      testSound: 'Play the sound',
      // Kinds.
      settings: 'What to notify about',
      kindDm: 'Direct messages',
      kindComment: 'Comments',
      kindAiHandover: 'Chats the AI handed over',
      kindApproval: 'Approvals',
      kindPostFailed: 'Posts that failed',
      kindPostPublished: 'Posts that went out',
      kindPostDeleted: 'Campaign posts deleted on a network',
      kindAccountTrouble: 'Accounts that need attention',
      kindAdRequest: 'Ad requests',
    },
  },
};
