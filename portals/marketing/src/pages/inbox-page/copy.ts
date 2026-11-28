import type { InboxChannel, SocialInboxItemKind, SocialWindowState } from './dm.queries';
import type { SocialInboxStatus, SocialInboxView } from './queries';
import type { SocialPlatform } from '../social-accounts-page/queries';

/**
 * The Inbox's enums mapped to their Localization keys, written out in full so
 * the translation gate can see each one is used.
 */
export const INBOX_STATUSES: readonly SocialInboxStatus[] = ['OPEN', 'REPLIED', 'DONE', 'SPAM'];

export const INBOX_STATUS_LABEL: Record<SocialInboxStatus, string> = {
  OPEN: 'marketing.inbox.statusOpen',
  REPLIED: 'marketing.inbox.statusReplied',
  DONE: 'marketing.inbox.statusDone',
  SPAM: 'marketing.inbox.statusSpam',
};

export const INBOX_STATUS_COLORS = { OPEN: 'info', REPLIED: 'success', DONE: 'default', SPAM: 'warning' } as const;

/** The views a summary card opens, in card order, with the summary field it counts. */
export const INBOX_CARDS = [
  { view: 'OPEN', field: 'open', label: 'marketing.inbox.cardOpen' },
  { view: 'FLAGGED', field: 'flagged', label: 'marketing.inbox.cardFlagged' },
  { view: 'UNASSIGNED', field: 'unassigned', label: 'marketing.inbox.cardUnassigned' },
  { view: 'MINE', field: 'mine', label: 'marketing.inbox.cardMine' },
] as const;

const VIEWS: readonly SocialInboxView[] = ['OPEN', 'FLAGGED', 'UNASSIGNED', 'MINE', 'ALL'];
const isView = (value: string | null): value is SocialInboxView => VIEWS.some((view) => view === value);

/** The view the URL names (`?view=FLAGGED`); everything when it names none (or one it does not know). */
export const inboxViewOf = (params: URLSearchParams): SocialInboxView => {
  const view = params.get('view');
  return isView(view) ? view : 'ALL';
};

/**
 * The longest direct message each network takes. The server's DM_LIMIT
 * (social.window.ts) is the truth and checks every send; this mirrors it for
 * the New message counter, before a conversation (and its max_length) is open.
 */
export const DM_MAX_LENGTH = { INSTAGRAM: 1000, FACEBOOK: 2000 } as const satisfies Partial<Record<SocialPlatform, number>>;

/** The longest reply a network takes; what to show while the capabilities are loading. */
export const FALLBACK_REPLY_MAX = 280;

/** The channel tabs, in tab order: everything, DMs, comments, Threads replies. */
export const INBOX_CHANNELS: readonly InboxChannel[] = ['all', 'dms', 'comments', 'threads'];

export const INBOX_CHANNEL_LABEL: Record<InboxChannel, string> = {
  all: 'marketing.inbox.channelAll',
  dms: 'marketing.inbox.channelDms',
  comments: 'marketing.inbox.channelComments',
  threads: 'marketing.inbox.channelThreads',
};

/** Meta's messaging window, as a conversation shows it. */
export const WINDOW_LABEL: Record<SocialWindowState, string> = {
  OPEN: 'marketing.inbox.windowOpen',
  HUMAN_AGENT: 'marketing.inbox.windowHumanAgent',
  CLOSED: 'marketing.inbox.windowClosed',
};

export const WINDOW_COLORS = { OPEN: 'success', HUMAN_AGENT: 'warning', CLOSED: 'default' } as const;

/** What a row of the All tab is. */
export const ITEM_KIND_LABEL: Record<SocialInboxItemKind, string> = {
  COMMENT: 'marketing.inbox.kindComment',
  THREADS_REPLY: 'marketing.inbox.kindThreadsReply',
  DM: 'marketing.inbox.kindDm',
};

/** The comment queue's server channel for a comment tab. */
export const COMMENT_CHANNEL = { comments: 'COMMENTS', threads: 'THREADS_REPLIES' } as const;
