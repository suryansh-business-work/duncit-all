import type { SocialPublishStatus, SocialScheduledPost } from '../publish.queries';

/** A post parked for a manager can still be edited — the server reopens its approval. */
const EDITABLE: ReadonlySet<SocialPublishStatus> = new Set<SocialPublishStatus>(['DRAFT', 'PENDING_APPROVAL', 'SCHEDULED']);

/** Whether the composer may rewrite a post in this state — the server's own rule. */
export const canEditPost = (status: SocialPublishStatus): boolean => EDITABLE.has(status);

/** Anything but a post going out right now can be deleted; one already out stays on the network. */
export const canDeletePost = (status: SocialPublishStatus): boolean => status !== 'PUBLISHING';

/** Out on at least one network, and so with something to be told about it. */
export const isOutSomewhere = (post: Pick<SocialScheduledPost, 'targets'>): boolean => post.targets.some((target) => target.status === 'PUBLISHED');
