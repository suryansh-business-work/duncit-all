import type { AuthUser } from '@context';
import { hasRole } from '@middleware/rbac';
import { TUTORIAL_RW } from '@modules/support/tutorial/tutorial.access';
import { APP_PAGE_ROLES } from '../appPage/appPage.access';
import type { VideoCaptionOwner } from './videoCaption.model';

/** Who manages a video's captions: whoever may edit the video itself. */
export const captionStaffRoles = (kind: VideoCaptionOwner): readonly string[] => (kind === 'TUTORIAL' ? TUTORIAL_RW : APP_PAGE_ROLES);

/** Everyone who manages some captions — Speech Intelligence's read list for this integration. */
export const CAPTION_STAFF_ROLES: readonly string[] = [...new Set([...TUTORIAL_RW, ...APP_PAGE_ROLES])];

export const isCaptionStaff = (user: AuthUser | null, kind: VideoCaptionOwner): boolean => !!user && hasRole(user, captionStaffRoles(kind));
