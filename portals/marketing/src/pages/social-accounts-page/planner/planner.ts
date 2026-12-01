import { createContext, useContext, type RefObject } from 'react';
import type { SocialPublishStatus, SocialQualityMark, SocialScheduledPost } from '../publish.queries';
import type { PostRef } from './queries';

/** What the planner needs to know of a post: a calendar entry carries it already, and a Duncit post gives it through `plannerPostOf`. */
export interface PlannerPost extends PostRef {
  status: SocialPublishStatus;
  text: string;
  /** When it goes or went out; null for a draft with no date. */
  at: string | null;
  labels: string[];
  quality: SocialQualityMark | null;
}

export const plannerPostOf = (post: SocialScheduledPost): PlannerPost => ({
  kind: 'PLANNED',
  id: post.id,
  status: post.status,
  text: post.text,
  at: post.published_at ?? post.scheduled_at,
  labels: post.labels,
  quality: post.quality,
});

export const keyOf = ({ kind, id }: PostRef): string => `${kind} ${id}`;

export const refOf = ({ kind, id }: PostRef): PostRef => ({ kind, id });

const OUT: ReadonlySet<SocialPublishStatus> = new Set<SocialPublishStatus>(['PUBLISHED', 'PARTIAL']);
const WAITING: ReadonlySet<SocialPublishStatus> = new Set<SocialPublishStatus>(['SCHEDULED', 'PENDING_APPROVAL']);

type Placed = Pick<PlannerPost, 'kind' | 'status'>;

/** Written in Duncit, and so ours to change. */
export const isPlanned = (post: Placed): boolean => post.kind === 'PLANNED';

/** Out on at least one network. */
export const isOut = (post: Placed): boolean => post.kind === 'PUBLISHED' || OUT.has(post.status);

/** On its way out, and so it can be taken back. */
export const isWaiting = (post: Placed): boolean => isPlanned(post) && WAITING.has(post.status);

/** Still to go out, and so its time can change: the server's own rule. */
export const isMovable = (post: Placed): boolean => isWaiting(post) || (isPlanned(post) && post.status === 'DRAFT');

/** Going out this very moment: nothing can be done with it. */
export const isBusy = (post: Placed): boolean => post.status === 'PUBLISHING';

/** A post being dragged, and the day it comes from. */
export interface DraggedPost {
  post: PlannerPost;
  day: string;
}

/** What can be done with posts anywhere on the calendar and its lists. */
export interface Planner {
  /** A score under this is shown as needing work. */
  minScore: number;
  /** The posts ticked so far, by key; null while posts are not being selected. */
  picked: ReadonlyMap<string, PlannerPost> | null;
  toggle: (post: PlannerPost) => void;
  /** The post in the person's hand, while one is dragged. */
  drag: RefObject<DraggedPost | null>;
  /** Open the post in the composer, read fresh from the server. */
  edit: (post: PostRef) => Promise<void>;
  /** Open a copy of the post in the composer. */
  duplicate: (post: PostRef) => Promise<void>;
  remove: (posts: PlannerPost[]) => void;
  reschedule: (posts: PlannerPost[]) => void;
  label: (posts: PlannerPost[]) => void;
  toDrafts: (posts: PlannerPost[]) => Promise<void>;
  /** Put a post on another day, at the hour it had. */
  moveToDay: (post: PlannerPost, fromDay: string, toDay: string) => Promise<void>;
  showQuality: (post: PlannerPost) => void;
  checkQuality: (posts: PostRef[]) => Promise<void>;
}

/** Null where posts are only shown, as on a campaign's page. */
export const PlannerContext = createContext<Planner | null>(null);

export const usePlanner = (): Planner | null => useContext(PlannerContext);
