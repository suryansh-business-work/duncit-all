import { logs } from '@duncit/logs';
import type { Translate } from '@duncit/shell';
import type { LearningCard, LearningProgress, StaffLearningPortal } from './types';

/** This console's logger. */
export const LEARNING_PORTAL_LOGGER = logs.portal.learning;

/** How long a search box waits after the last key before it asks the server. */
export const SEARCH_DEBOUNCE_MS = 300;

/** The roles that read everyone's progress and manage the videos (the server checks them again). */
export const LEARNING_MANAGER_ROLES: readonly string[] = ['SUPER_ADMIN', 'LEARNING_MANAGER'];

export const isLearningManager = (roles: readonly string[] | null | undefined): boolean =>
  (roles ?? []).some((role) => LEARNING_MANAGER_ROLES.includes(role));

/** The server's error code (FORBIDDEN, NOT_FOUND...) of a failed operation, when it sent one. */
export function errorCodeOf(error: unknown): string | undefined {
  const shape = error as { graphQLErrors?: ReadonlyArray<{ extensions?: { code?: unknown } }>; errors?: ReadonlyArray<{ extensions?: { code?: unknown } }> } | null;
  const code = (shape?.graphQLErrors?.[0] ?? shape?.errors?.[0])?.extensions?.code;
  return typeof code === 'string' ? code : undefined;
}

/** Paths. A video and a playlist each have one address, so each can be copied and shared. */
export const portalPath = (portal: string) => `/p/${encodeURIComponent(portal)}`;
export const playlistPath = (portal: string, slug: string) => `${portalPath(portal)}/list/${encodeURIComponent(slug)}`;
export const TEAM_PATH = '/team';
export const userReportPath = (userId: string) => `${TEAM_PATH}/${encodeURIComponent(userId)}`;

export interface WatchPathOptions {
  /** The playlist slug the viewer is going through. */
  list?: string | null;
  /** The portal it belongs to: saves the watch page a lookup. Not part of a shared link. */
  portal?: string | null;
  /** Where to start, in seconds. */
  t?: number | null;
  /** A comment to scroll to and highlight. */
  c?: string | null;
}

export function watchPath(id: string, options: WatchPathOptions = {}): string {
  const params = new URLSearchParams();
  if (options.t) params.set('t', String(Math.floor(options.t)));
  if (options.list) params.set('list', options.list);
  if (options.portal) params.set('p', options.portal);
  if (options.c) params.set('c', options.c);
  const query = params.toString();
  return `/watch/${encodeURIComponent(id)}${query ? `?${query}` : ''}`;
}

/** A path as the full address anyone can open (the page's own origin). */
export const absoluteUrl = (path: string, origin: string = globalThis.location?.origin ?? ''): string => `${origin}${path}`;

/**
 * A playlist's value in the URL: its label in lower case, every run of
 * characters that are not letters or digits turned into one dash. The server's
 * `LearningPlaylistProgress.slug` is built the same way.
 */
export const playlistSlug = (label: string): string =>
  label
    .normalize('NFKD')
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, '-')
    .replaceAll(/^-+|-+$/g, '');

/** True when a URL's slug names this playlist label (compared after the same clean-up). */
export const matchesSlug = (label: string | null | undefined, slug: string): boolean =>
  Boolean(label) && playlistSlug(label as string) === playlistSlug(slug);

/**
 * A portal's name: the server's label, else the shipped name for its key
 * (`learning.portals.<key>`), else the key itself for a portal added later.
 */
export function portalName(t: Translate, entry: Pick<StaffLearningPortal, 'portal' | 'label'>): string {
  if (entry.label) return entry.label;
  const key = `learning.portals.${entry.portal}`;
  const name = t(key);
  return name === key ? entry.portal : name;
}

/** What the progress helpers read: a card, or a watch-page row (whose progress may be left out). */
type ProgressSource = Pick<LearningCard, 'watched_by_me'> & { my_progress?: LearningProgress | null };

/** Done when the server counted it complete, or it was marked watched. */
export const isDone = (card: ProgressSource): boolean =>
  Boolean(card.my_progress?.completed) || card.watched_by_me;

/** 0 to 100: how much of the video the person has covered. */
export function cardPercent(card: ProgressSource): number {
  if (isDone(card)) return 100;
  const pct = card.my_progress?.watched_pct ?? 0;
  return Math.min(100, Math.max(0, Number.isFinite(pct) ? pct : 0));
}

/** One playlist of a portal, as a section: its videos in order and how far along the person is. */
export interface PlaylistSection {
  /** The slug in its URL; '' for the videos filed in no playlist. */
  slug: string;
  /** The playlist's name; null for the videos filed in no playlist. */
  label: string | null;
  cards: LearningCard[];
  done: number;
  seconds: number;
}

/** The videos grouped by playlist, in the order each playlist first appears; unfiled videos come last. */
export function groupByPlaylist(cards: readonly LearningCard[]): PlaylistSection[] {
  const sections = new Map<string, PlaylistSection>();
  for (const card of cards) {
    const label = card.playlist?.trim() || null;
    const slug = label ? playlistSlug(label) : '';
    const section = sections.get(slug) ?? { slug, label, cards: [], done: 0, seconds: 0 };
    section.cards.push(card);
    section.seconds += card.duration_sec;
    if (isDone(card)) section.done += 1;
    sections.set(slug, section);
  }
  const all = [...sections.values()];
  return [...all.filter((section) => section.label), ...all.filter((section) => !section.label)];
}

/** Done out of total as a 0 to 100 percentage. */
export const percentOf = (done: number, total: number): number => (total > 0 ? Math.round((done / total) * 100) : 0);

/** The managers' screen for adding, editing and ordering videos. */
export const UPLOADS_PATH = '/settings/uploads';

/** Up to two capital letters for a person's avatar: "Riya Sen" -> "RS", "riya" -> "R". */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0].charAt(0);
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
  return `${first}${last}`.toUpperCase();
}
