import type { DrivePlace } from '../copy';
import type { DriveKind, DriveSearchInput } from '../queries';

/** One folder on the way down from where browsing started. */
export interface TrailStep {
  id: string;
  name: string;
}

export interface BrowseState {
  place: DrivePlace;
  kind: DriveKind | null;
  /** The search, as submitted; '' lists instead of searching. */
  text: string;
  trail: TrailStep[];
}

export const PAGE_SIZE = 100;
const DRIVE_PREFIX = 'drive:';

export const sharedDriveOf = (place: DrivePlace): string | null => (place.startsWith(DRIVE_PREFIX) ? place.slice(DRIVE_PREFIX.length) : null);
export const placeOfDrive = (driveId: string): DrivePlace => `drive:${driveId}`;

/** A Shared Drive by its name, or by its id while the list of drives is not in yet. */
export const sharedDriveName = (driveId: string, drives: readonly TrailStep[]): string => drives.find((drive) => drive.id === driveId)?.name ?? driveId;

/**
 * What googleDriveSearch is asked for. An open folder lists that folder (a
 * Shared Drive's root folder has the drive's own id). A search in My Drive
 * looks through everything, because My Drive alone is only its top level.
 */
export function listingInput({ place, kind, text, trail }: BrowseState): DriveSearchInput {
  const base: DriveSearchInput = { page_size: PAGE_SIZE, ...(kind ? { kind } : {}), ...(text ? { text } : {}) };
  const open = trail.at(-1);
  if (open) return { ...base, folder: open.id };
  const driveId = sharedDriveOf(place);
  if (driveId) return text ? { ...base, shared_drive_id: driveId } : { ...base, folder: driveId };
  if (place === 'MY_DRIVE' && text) return { ...base, scope: 'ALL' };
  return { ...base, scope: place as 'MY_DRIVE' | 'SHARED_WITH_ME' | 'ALL' };
}
