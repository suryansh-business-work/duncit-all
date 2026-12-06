import type { StatusChipColor } from '@duncit/ui';
import type { GoogleDriveCheckStatus, GoogleDriveIdentitySource, GoogleDriveShareRole, GoogleDriveShareType } from '@duncit/gql-types';
import type { DriveKind } from './queries';

/**
 * What the Google Drive page renders, mapped to its Localization keys —
 * written out in full so the translation gate can see every key it shows.
 */

export type DriveTab = 'browse' | 'accounts' | 'insights' | 'diagnostics';

export const DRIVE_TABS: readonly { value: DriveTab; label: string }[] = [
  { value: 'browse', label: 'marketing.googleDrive.tabBrowse' },
  { value: 'accounts', label: 'marketing.googleDrive.tabAccounts' },
  { value: 'insights', label: 'marketing.googleDrive.tabInsights' },
  { value: 'diagnostics', label: 'marketing.googleDrive.tabDiagnostics' },
];

export const KIND_LABEL: Record<DriveKind, string> = {
  FOLDER: 'marketing.googleDrive.kindFolder',
  VIDEO: 'marketing.googleDrive.kindVideo',
  IMAGE: 'marketing.googleDrive.kindImage',
  AUDIO: 'marketing.googleDrive.kindAudio',
  PDF: 'marketing.googleDrive.kindPdf',
  DOCUMENT: 'marketing.googleDrive.kindDocument',
  SPREADSHEET: 'marketing.googleDrive.kindSpreadsheet',
  PRESENTATION: 'marketing.googleDrive.kindPresentation',
  OTHER: 'marketing.googleDrive.kindOther',
};

export const KIND_COLOR: Record<DriveKind, StatusChipColor> = {
  FOLDER: 'default',
  VIDEO: 'primary',
  IMAGE: 'success',
  AUDIO: 'secondary',
  PDF: 'error',
  DOCUMENT: 'info',
  SPREADSHEET: 'success',
  PRESENTATION: 'warning',
  OTHER: 'default',
};

/** The kinds the browse filter offers; null is every file. */
export const KIND_FILTERS: readonly (DriveKind | null)[] = [null, 'VIDEO', 'IMAGE', 'AUDIO', 'PDF', 'DOCUMENT', 'FOLDER'];

/** Where the browse list reads from: My Drive, Shared with me, everything, or one Shared Drive (its id). */
export type DrivePlace = 'MY_DRIVE' | 'SHARED_WITH_ME' | 'ALL' | `drive:${string}`;

export const PLACE_LABEL: Record<'MY_DRIVE' | 'SHARED_WITH_ME' | 'ALL', string> = {
  MY_DRIVE: 'marketing.googleDrive.placeMyDrive',
  SHARED_WITH_ME: 'marketing.googleDrive.placeSharedWithMe',
  ALL: 'marketing.googleDrive.placeEverything',
};

export const SOURCE_LABEL: Record<GoogleDriveIdentitySource, string> = {
  OAUTH: 'marketing.googleDrive.sourceOauth',
  SERVICE_ACCOUNT: 'marketing.googleDrive.sourceServiceAccount',
};

export const CHECK_COLOR: Record<GoogleDriveCheckStatus, StatusChipColor> = { PASS: 'success', WARN: 'warning', FAIL: 'error', SKIPPED: 'default' };

export const CHECK_LABEL: Record<GoogleDriveCheckStatus, string> = {
  PASS: 'marketing.googleDrive.checkPass',
  WARN: 'marketing.googleDrive.checkWarn',
  FAIL: 'marketing.googleDrive.checkFail',
  SKIPPED: 'marketing.googleDrive.checkSkipped',
};

export const SHARE_TYPES: readonly GoogleDriveShareType[] = ['USER', 'GROUP', 'DOMAIN', 'ANYONE'];
export const SHARE_ROLES: readonly GoogleDriveShareRole[] = ['READER', 'COMMENTER', 'WRITER'];

export const SHARE_TYPE_LABEL: Record<GoogleDriveShareType, string> = {
  USER: 'marketing.googleDrive.shareTypeUser',
  GROUP: 'marketing.googleDrive.shareTypeGroup',
  DOMAIN: 'marketing.googleDrive.shareTypeDomain',
  ANYONE: 'marketing.googleDrive.shareTypeAnyone',
};

export const SHARE_ROLE_LABEL: Record<GoogleDriveShareRole, string> = {
  READER: 'marketing.googleDrive.shareRoleReader',
  COMMENTER: 'marketing.googleDrive.shareRoleCommenter',
  WRITER: 'marketing.googleDrive.shareRoleWriter',
};

/** A permission's role as Google spells it (lowercase, owner included), as a label. */
export const PERMISSION_ROLE_LABEL: Record<string, string> = {
  owner: 'marketing.googleDrive.roleOwner',
  organizer: 'marketing.googleDrive.roleOrganizer',
  fileOrganizer: 'marketing.googleDrive.roleFileOrganizer',
  writer: 'marketing.googleDrive.shareRoleWriter',
  commenter: 'marketing.googleDrive.shareRoleCommenter',
  reader: 'marketing.googleDrive.shareRoleReader',
};

/** The kinds the Media Library takes in; anything else has no import button. */
export const IMPORTABLE_KINDS: ReadonlySet<DriveKind> = new Set(['VIDEO', 'IMAGE', 'AUDIO']);

/** The account id that means "the service account" to setGoogleDriveDefaultAccount. */
export const SERVICE_ACCOUNT = 'SERVICE_ACCOUNT';

/** The share form's limits: the server's (googleDrive.inputs.ts). */
export const SHARE_LIMITS = { email: 254, domain: 253, message: 1000 } as const;

/** Each diagnostics check by name; a check the server adds later shows its key until it has one. */
export const CHECK_KEY_LABEL: Record<string, string> = {
  oauth_client: 'marketing.googleDrive.checkOauthClient',
  service_account: 'marketing.googleDrive.checkServiceAccount',
  accounts: 'marketing.googleDrive.checkAccounts',
  scope: 'marketing.googleDrive.checkScope',
  identity: 'marketing.googleDrive.checkIdentity',
  reach: 'marketing.googleDrive.checkReach',
  token: 'marketing.googleDrive.checkToken',
  drive_api: 'marketing.googleDrive.checkDriveApi',
  listing: 'marketing.googleDrive.checkListing',
};
