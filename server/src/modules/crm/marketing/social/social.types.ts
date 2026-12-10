/**
 * Marketing → Social Accounts: the vocabulary every file in this module shares.
 *
 * A PROVIDER is the app a marketer connects through; a PLATFORM is the network
 * an account lives on. Every network has its own app: Instagram, Facebook and
 * Threads are three separate apps with three separate credential entries,
 * never one shared Meta app. The two words still differ for one case — an
 * Instagram account connected through Facebook before Instagram had its own
 * app keeps provider FACEBOOK (its token is a Page token) on platform INSTAGRAM.
 */

export const SOCIAL_PROVIDERS = ['INSTAGRAM', 'FACEBOOK', 'THREADS', 'YOUTUBE', 'LINKEDIN', 'X'] as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];

/** The Marketing page the OAuth callback lands the marketer back on — the one they pressed Connect from. */
export const SOCIAL_CONNECT_RETURNS = ['ACCOUNTS', 'CALENDAR'] as const;
export type SocialConnectReturn = (typeof SOCIAL_CONNECT_RETURNS)[number];

export const SOCIAL_PLATFORMS = ['INSTAGRAM', 'FACEBOOK', 'THREADS', 'YOUTUBE', 'LINKEDIN', 'X'] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

/** EXPIRED needs a person to reconnect; ERROR is retried on the next sync. */
export const SOCIAL_ACCOUNT_STATUSES = ['CONNECTED', 'EXPIRED', 'ERROR'] as const;
export type SocialAccountStatus = (typeof SOCIAL_ACCOUNT_STATUSES)[number];

export const SOCIAL_AI_STATUSES = ['PENDING', 'CLEAN', 'FLAGGED'] as const;
export type SocialAiStatus = (typeof SOCIAL_AI_STATUSES)[number];

export const SOCIAL_SENTIMENTS = ['POSITIVE', 'NEUTRAL', 'NEGATIVE'] as const;
export type SocialSentiment = (typeof SOCIAL_SENTIMENTS)[number];

export const SOCIAL_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type SocialSeverity = (typeof SOCIAL_SEVERITIES)[number];

export const SOCIAL_REVIEW_STATUSES = ['OPEN', 'REVIEWED'] as const;
export type SocialReviewStatus = (typeof SOCIAL_REVIEW_STATUSES)[number];

/**
 * Where a comment stands in the Inbox: waiting for somebody, answered on the
 * network, dealt with without a reply, or junk. `review_status` is kept in
 * step (OPEN stays OPEN, the rest are REVIEWED) for the Monitoring tab.
 */
export const SOCIAL_INBOX_STATUSES = ['OPEN', 'REPLIED', 'DONE', 'SPAM'] as const;
export type SocialInboxStatus = (typeof SOCIAL_INBOX_STATUSES)[number];

/** A direct-message conversation's messages: what the person sent us, and what we sent back. */
export const SOCIAL_MESSAGE_DIRECTIONS = ['IN', 'OUT'] as const;
export type SocialMessageDirection = (typeof SOCIAL_MESSAGE_DIRECTIONS)[number];

/** RECEIVED for an inbound message; an outbound one is SENT once the network took it, FAILED when it refused. */
export const SOCIAL_MESSAGE_STATUSES = ['RECEIVED', 'SENT', 'FAILED'] as const;
export type SocialMessageStatus = (typeof SOCIAL_MESSAGE_STATUSES)[number];

/**
 * Meta's messaging window for a conversation: free-form replies within 24
 * hours of the person's last message, a human agent's reply (HUMAN_AGENT tag)
 * up to 7 days, nothing after — and nothing ever to someone who never wrote.
 */
export const SOCIAL_WINDOW_STATES = ['OPEN', 'HUMAN_AGENT', 'CLOSED'] as const;
export type SocialWindowState = (typeof SOCIAL_WINDOW_STATES)[number];

/** What a file sent in a chat is; which kinds a network takes is in social.chat.channels.ts. */
export const SOCIAL_CHAT_ATTACHMENT_KINDS = ['IMAGE', 'VIDEO', 'AUDIO', 'FILE'] as const;
export type SocialChatAttachmentKind = (typeof SOCIAL_CHAT_ATTACHMENT_KINDS)[number];

/** What the AI read a chat as; its 0-100 score sits beside it. */
export const SOCIAL_CHAT_LABELS = ['HOT_LEAD', 'INTERESTED', 'SUPPORT', 'COMPLAINT', 'GENERAL', 'SPAM'] as const;
export type SocialChatLabel = (typeof SOCIAL_CHAT_LABELS)[number];

/** The leads a chat can be mapped to: the five CRM lead kinds and the CRM's WhatsApp leads. */
export const SOCIAL_CHAT_LEAD_TYPES = ['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD', 'WA_LEAD'] as const;
export type SocialChatLeadType = (typeof SOCIAL_CHAT_LEAD_TYPES)[number];

/** The overall feeling of a chat; its 0-100 score sits beside it (0 very unhappy, 50 neutral, 100 very happy). */
export const SOCIAL_CHAT_MOODS = ['POSITIVE', 'NEUTRAL', 'NEGATIVE', 'MIXED'] as const;
export type SocialChatMood = (typeof SOCIAL_CHAT_MOODS)[number];

/** Which way the feeling is going over the chat. */
export const SOCIAL_CHAT_TRENDS = ['UP', 'STEADY', 'DOWN'] as const;
export type SocialChatTrend = (typeof SOCIAL_CHAT_TRENDS)[number];

export const SOCIAL_CHAT_EMOTIONS = ['HAPPY', 'EXCITED', 'CURIOUS', 'GRATEFUL', 'CALM', 'CONFUSED', 'WORRIED', 'DISAPPOINTED', 'FRUSTRATED', 'ANGRY'] as const;
export type SocialChatEmotion = (typeof SOCIAL_CHAT_EMOTIONS)[number];

/**
 * Why the AI stopped answering a chat until a person looks: they asked for a
 * person, they tried to change the AI's rules, the matter is sensitive, the
 * facts do not answer it, its draft broke a rule, it answered as often as it
 * may, or the AI or the network failed.
 */
export const SOCIAL_AI_PAUSES = ['HUMAN_ASKED', 'INJECTION', 'SENSITIVE', 'UNSURE', 'UNSAFE_REPLY', 'LIMIT', 'FAILED'] as const;
export type SocialAiPause = (typeof SOCIAL_AI_PAUSES)[number];

/** The slices of the Inbox its summary cards open. */
export const SOCIAL_INBOX_VIEWS = ['OPEN', 'FLAGGED', 'UNASSIGNED', 'MINE', 'ALL'] as const;
export type SocialInboxView = (typeof SOCIAL_INBOX_VIEWS)[number];

/**
 * A post written in Duncit: a draft, waiting for a reviewer's yes, waiting for
 * its time, going out, or out.
 */
export const SOCIAL_PUBLISH_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'SCHEDULED',
  'PUBLISHING',
  'PUBLISHED',
  'PARTIAL',
  'FAILED',
] as const;
export type SocialPublishStatus = (typeof SOCIAL_PUBLISH_STATUSES)[number];

/** One network a post is going to — each succeeds or fails on its own. */
export const SOCIAL_TARGET_STATUSES = ['PENDING', 'PUBLISHED', 'FAILED'] as const;
export type SocialTargetStatus = (typeof SOCIAL_TARGET_STATUSES)[number];

export const SOCIAL_MEDIA_TYPES = ['IMAGE', 'VIDEO'] as const;
export type SocialMediaType = (typeof SOCIAL_MEDIA_TYPES)[number];

/** How a post shows: in the feed (two or more media make a carousel), as a Reel, or as a 24-hour Story. */
export const SOCIAL_POST_TYPES = ['FEED', 'REEL', 'STORY'] as const;
export type SocialPostType = (typeof SOCIAL_POST_TYPES)[number];

export const SOCIAL_IDEA_STATUSES = ['NEW', 'USED', 'DISMISSED'] as const;
export type SocialIdeaStatus = (typeof SOCIAL_IDEA_STATUSES)[number];

export const SOCIAL_IDEA_FORMATS = ['TEXT', 'IMAGE', 'VIDEO'] as const;
export type SocialIdeaFormat = (typeof SOCIAL_IDEA_FORMATS)[number];

/** One network's app, as configured under Marketing → Settings → Integrations (one entry per network). */
export interface SocialAppCredentials {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** LinkedIn's `LinkedIn-Version` header or a Meta app's Graph version; '' for the others. */
  version: string;
  /**
   * The Facebook Login for Business configuration (Instagram and Facebook
   * only). When set, Meta takes the permissions and assets from it; '' falls
   * back to asking for the default permission list.
   */
  configId?: string;
}

export interface SocialTokens {
  access_token: string;
  refresh_token: string;
  /** Null for a token that does not expire (a Facebook Page token). */
  expires_at: Date | null;
  scopes: string[];
}

/** An account a finished OAuth handshake handed back, ready to be stored. */
export interface DiscoveredAccount {
  platform: SocialPlatform;
  external_id: string;
  name: string;
  handle: string;
  avatar_url: string;
  profile_url: string;
  followers: number;
  tokens: SocialTokens;
  /** Per-platform ids a reader needs later (a channel's uploads playlist). */
  meta: Record<string, string>;
}

/** What a reader needs of a stored account — its tokens included. */
export interface SocialAccountHandle {
  /** The app the token came from; an Instagram reader picks its Graph host from it. */
  provider: SocialProvider;
  platform: SocialPlatform;
  external_id: string;
  handle: string;
  access_token: string;
  refresh_token: string;
  meta: Record<string, string>;
}

export interface FetchedProfile {
  name: string;
  handle: string;
  avatar_url: string;
  followers: number;
  /** What the profile says about itself; only networks that give it (Instagram) set these, the rest leave what is stored. */
  bio?: string;
  website?: string;
  /** Null when the network did not say. */
  following?: number | null;
  media_count?: number | null;
}

export interface FetchedPost {
  external_id: string;
  text: string;
  media_url: string;
  permalink: string;
  published_at: Date;
  likes: number;
  comments: number;
  shares: number;
  /** Null where the network does not report views to this app. */
  views: number | null;
}

export interface FetchedComment {
  external_id: string;
  author_name: string;
  author_handle: string;
  text: string;
  permalink: string;
  published_at: Date;
  likes: number;
}

/** The post a comment read is about. */
export interface PostRef {
  external_id: string;
  permalink: string;
}

/** The OAuth half of a provider: the consent screen, the code exchange, and letting go. */
export interface SocialConnector {
  /** `reauth`: a Reconnect — ask again for permissions the person once declined (Meta skips them silently otherwise). */
  /** `directMessages`: also ask for the DM permissions, on a network whose app has them only when set up so (X). */
  /** `followers`: also ask for the permission to read who follows the account (X, whose list is paid for). */
  authorizeUrl(input: { creds: SocialAppCredentials; state: string; challenge: string; reauth?: boolean; directMessages?: boolean; followers?: boolean }): string;
  connect(input: { code: string; creds: SocialAppCredentials; verifier: string }): Promise<DiscoveredAccount[]>;
  /**
   * Tell the network the token is no longer wanted, so a disconnect here is a
   * disconnect there too. Only for networks that document a revoke endpoint;
   * best effort — a refusal is logged, never a reason to keep the account.
   */
  revoke?(account: SocialAccountHandle, creds: SocialAppCredentials): Promise<void>;
}

/** One picture or clip of a post, by the CDN address the networks fetch it from. */
export interface PublishMedia {
  url: string;
  type: SocialMediaType;
  /** Pixels and seconds the composer measured; absent (or null) when it could not, and then no shape rule applies. */
  width?: number | null;
  height?: number | null;
  duration_s?: number | null;
}

/**
 * What a post carries to every network it goes to. One item is a plain post;
 * two or more are a carousel. `media_url` / `media_type` are the first item
 * (or ''/null), so a reader that only knows one piece of media still works.
 */
export interface PublishContent {
  text: string;
  media: PublishMedia[];
  /** '' for a text-only post. */
  media_url: string;
  media_type: SocialMediaType | null;
  /** Instagram usernames invited as collaborators; only Instagram uses them (social.rules maxCollaborators). */
  collaborators?: string[];
  /** FEED when absent — every post stored before post types. */
  post_type?: SocialPostType;
  /** A network's own caption in place of `text` there; a network without one gets `text`. */
  captions?: Partial<Record<SocialPlatform, string>>;
  /** Posted as the first comment under an Instagram feed post or reel, once it is out. */
  first_comment?: string;
  /** Instagram-only settings (picture alt text, a reel's cover, audio name, trial); absent when none were set. */
  instagram?: InstagramExtras;
}

/** How a trial reel graduates to the followers: by hand, or by Instagram once it does well with non-followers. */
export const REEL_TRIALS = ['MANUAL', 'SS_PERFORMANCE'] as const;
export type ReelTrial = (typeof REEL_TRIALS)[number];

/**
 * What only Instagram takes. Alt text goes on every picture of a feed post or
 * carousel; the rest only on a post that goes out as a reel. A setting at its
 * default is absent, so a post without any reads exactly as before.
 */
export interface InstagramExtras {
  alt_text?: string;
  /** A picture of our own shown as the reel cover; Instagram prefers it to thumb_offset_ms. */
  cover_url?: string;
  /** The frame, in milliseconds from the start, used as the cover when there is no cover picture. */
  thumb_offset_ms?: number;
  /** Present only as false: the reel then shows on the Reels tab and not on the profile grid. */
  share_to_feed?: false;
  audio_name?: string;
  /** Shown to non-followers first; how it graduates. */
  trial?: ReelTrial;
}

export interface PublishResult {
  external_id: string;
  permalink: string;
  /** The post went out but its first comment did not; why. Absent when it went, or there was none. */
  first_comment_error?: string;
}

/** The writing half of a platform. */
export interface SocialPublisher {
  publish(account: SocialAccountHandle, content: PublishContent, creds: SocialAppCredentials): Promise<PublishResult>;
}

/** One provider app's keys, judged by the provider without a person signing in. */
export interface ProbeOutcome {
  ok: boolean;
  message: string;
}

/** The reading half of a platform. */
export interface SocialReader {
  /** How far back replies can be read at all (X search covers seven days). */
  commentWindowDays?: number;
  /** Only for tokens that expire and can be renewed without a person. */
  refresh?(account: SocialAccountHandle, creds: SocialAppCredentials): Promise<SocialTokens>;
  profile(account: SocialAccountHandle, creds: SocialAppCredentials): Promise<FetchedProfile>;
  posts(account: SocialAccountHandle, creds: SocialAppCredentials): Promise<FetchedPost[]>;
  comments(account: SocialAccountHandle, post: PostRef, creds: SocialAppCredentials): Promise<FetchedComment[]>;
}

/** What a reply is posted under: the comment's and its post's ids on the network. */
export interface ReplyTarget {
  comment_id: string;
  post_id: string;
}

/** The answering half of a platform — only for networks whose granted scopes allow it. */
export interface SocialReplier {
  reply(account: SocialAccountHandle, target: ReplyTarget, text: string, creds: SocialAppCredentials): Promise<{ external_id: string }>;
}
