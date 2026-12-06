import { gql } from '@apollo/client';
import type {
  GoogleDriveAccount,
  GoogleDriveCheck,
  GoogleDriveDiagnostics,
  GoogleDriveDuplicateGroup,
  GoogleDriveDuplicates,
  GoogleDriveFile,
  GoogleDriveImportOutcome,
  GoogleDriveKind,
  GoogleDriveKindStat,
  GoogleDrivePermission,
  GoogleDriveSearchInput,
  GoogleDriveShareInput,
  GoogleDriveStats,
  GoogleDriveStatus,
  GoogleDriveStorage,
  GoogleSharedDrive,
} from '@duncit/gql-types';

/**
 * Marketing › Create › Google Drive, as the API names it (googleDrive.schema.ts).
 * Every shape is the generated one, cut to the fields these screens read.
 */

export type DriveKind = GoogleDriveKind;
export type DriveStatus = Omit<GoogleDriveStatus, '__typename'>;
export type DriveAccount = Omit<GoogleDriveAccount, '__typename'>;
export type DriveFile = Pick<
  GoogleDriveFile,
  'id' | 'name' | 'kind' | 'mime_type' | 'size_bytes' | 'modified_at' | 'created_at' | 'owners' | 'web_view_link' | 'download_url' | 'thumbnail_url' | 'shared' | 'can_share' | 'width' | 'height' | 'duration_ms'
>;
export type DrivePermission = Omit<GoogleDrivePermission, '__typename'>;
export type DriveSharedDrive = Pick<GoogleSharedDrive, 'id' | 'name'>;
export type DriveSearchInput = GoogleDriveSearchInput;
export type DriveShareInput = GoogleDriveShareInput;
export type DriveKindStat = Omit<GoogleDriveKindStat, '__typename'>;
export type DriveStats = Omit<GoogleDriveStats, '__typename' | 'by_kind'> & { by_kind: DriveKindStat[] };
export type DriveDuplicateGroup = Omit<GoogleDriveDuplicateGroup, '__typename' | 'files'> & { files: Pick<DriveFile, 'id' | 'name' | 'web_view_link'>[] };
export type DriveDuplicates = Omit<GoogleDriveDuplicates, '__typename' | 'groups'> & { groups: DriveDuplicateGroup[] };
export type DriveStorage = Omit<GoogleDriveStorage, '__typename' | 'source'>;
export type DriveCheck = Omit<GoogleDriveCheck, '__typename'>;
export type DriveDiagnostics = Omit<GoogleDriveDiagnostics, '__typename' | 'checks'> & { checks: DriveCheck[] };
export type DriveImportOutcome = Omit<GoogleDriveImportOutcome, '__typename'>;
export interface DriveListing {
  files: DriveFile[];
  next_page_token: string;
  incomplete: boolean;
}

const FILE_FIELDS = gql`
  fragment GoogleDrivePageFile on GoogleDriveFile {
    id
    name
    kind
    mime_type
    size_bytes
    modified_at
    created_at
    owners
    web_view_link
    download_url
    thumbnail_url
    shared
    can_share
    width
    height
    duration_ms
  }
`;

const ACCOUNT_FIELDS = gql`
  fragment GoogleDrivePageAccount on GoogleDriveAccount {
    id
    email
    is_default
    scopes
    last_error
    last_error_at
    connected_at
    updated_at
  }
`;

export const GOOGLE_DRIVE_STATUS = gql`
  query GoogleDrivePageStatus {
    googleDriveStatus {
      configured
      service_account_email
      source
      account_email
      accounts
      oauth_configured
      redirect_uri
    }
  }
`;

export const GOOGLE_DRIVE_ACCOUNTS = gql`
  ${ACCOUNT_FIELDS}
  query GoogleDrivePageAccounts {
    googleDriveAccounts {
      ...GoogleDrivePageAccount
    }
  }
`;

export const START_GOOGLE_DRIVE_CONNECT = gql`
  mutation StartGoogleDriveConnect($login_hint: String) {
    startGoogleDriveConnect(login_hint: $login_hint)
  }
`;

export const SET_GOOGLE_DRIVE_DEFAULT = gql`
  ${ACCOUNT_FIELDS}
  mutation SetGoogleDriveDefaultAccount($account: String!) {
    setGoogleDriveDefaultAccount(account: $account) {
      ...GoogleDrivePageAccount
    }
  }
`;

export const DISCONNECT_GOOGLE_DRIVE = gql`
  mutation DisconnectGoogleDriveAccount($account_id: ID!) {
    disconnectGoogleDriveAccount(account_id: $account_id)
  }
`;

export const GOOGLE_SHARED_DRIVES = gql`
  query GoogleDrivePageSharedDrives {
    googleSharedDrives {
      id
      name
    }
  }
`;

export const GOOGLE_DRIVE_SEARCH = gql`
  ${FILE_FIELDS}
  query GoogleDrivePageSearch($input: GoogleDriveSearchInput) {
    googleDriveSearch(input: $input) {
      files {
        ...GoogleDrivePageFile
      }
      next_page_token
      incomplete
    }
  }
`;

export const GOOGLE_DRIVE_PERMISSIONS = gql`
  query GoogleDrivePagePermissions($file: String!) {
    googleDrivePermissions(file: $file) {
      id
      type
      role
      email
      domain
      display_name
    }
  }
`;

export const SHARE_GOOGLE_DRIVE_FILE = gql`
  mutation ShareGoogleDriveFile($input: GoogleDriveShareInput!) {
    shareGoogleDriveFile(input: $input) {
      id
    }
  }
`;

export const REMOVE_GOOGLE_DRIVE_PERMISSION = gql`
  mutation RemoveGoogleDrivePermission($file: String!, $permission_id: String!) {
    removeGoogleDrivePermission(file: $file, permission_id: $permission_id)
  }
`;

export const IMPORT_GOOGLE_DRIVE_FILES = gql`
  mutation ImportGoogleDriveFilesToMediaLibrary($input: GoogleDriveImportInput!) {
    importGoogleDriveFilesToMediaLibrary(input: $input) {
      file_id
      name
      ok
      asset_id
      error
    }
  }
`;

export const GOOGLE_DRIVE_STORAGE = gql`
  query GoogleDrivePageStorage {
    googleDriveStorage {
      email
      display_name
      limit_bytes
      usage_bytes
      drive_bytes
      trash_bytes
    }
  }
`;

export const GOOGLE_DRIVE_MEDIA_STATS = gql`
  query GoogleDrivePageMediaStats($input: GoogleDriveScanInput) {
    googleDriveMediaStats(input: $input) {
      files
      total_bytes
      folders_scanned
      truncated
      incomplete
      scanned_at
      by_kind {
        kind
        count
        bytes
      }
    }
  }
`;

export const GOOGLE_DRIVE_DUPLICATES = gql`
  query GoogleDrivePageDuplicates($input: GoogleDriveScanInput) {
    googleDriveDuplicates(input: $input) {
      files_scanned
      truncated
      incomplete
      total_groups
      wasted_bytes
      groups {
        md5_checksum
        size_bytes
        count
        wasted_bytes
        files {
          id
          name
          web_view_link
        }
      }
    }
  }
`;

export const GOOGLE_DRIVE_DIAGNOSTICS = gql`
  query GoogleDrivePageDiagnostics {
    googleDriveDiagnostics {
      checked_at
      source
      account_email
      checks {
        key
        status
        detail
        fix
      }
    }
  }
`;
