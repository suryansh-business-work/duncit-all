import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import {
  DISCONNECT_GOOGLE_DRIVE,
  GOOGLE_DRIVE_ACCOUNTS,
  GOOGLE_DRIVE_DIAGNOSTICS,
  GOOGLE_DRIVE_DUPLICATES,
  GOOGLE_DRIVE_MEDIA_STATS,
  GOOGLE_DRIVE_PERMISSIONS,
  GOOGLE_DRIVE_SEARCH,
  GOOGLE_DRIVE_STATUS,
  GOOGLE_DRIVE_STORAGE,
  GOOGLE_SHARED_DRIVES,
  IMPORT_GOOGLE_DRIVE_FILES,
  REMOVE_GOOGLE_DRIVE_PERMISSION,
  SET_GOOGLE_DRIVE_DEFAULT,
  SHARE_GOOGLE_DRIVE_FILE,
  START_GOOGLE_DRIVE_CONNECT,
  type DriveAccount,
  type DriveCheck,
  type DriveFile,
  type DrivePermission,
  type DriveSearchInput,
  type DriveShareInput,
  type DriveStatus,
} from '../../src/pages/google-drive-page/queries';

/** Fixtures and Apollo mocks for Marketing › Google Drive, every object carrying its __typename. */

const MANY = 20;
const failure = (message: string) => ({ errors: [new GraphQLError(message)] });

export const driveStatus = (over: Partial<DriveStatus> = {}): DriveStatus => ({
  configured: true,
  service_account_email: 'duncit@duncit-498810.iam.gserviceaccount.com',
  source: 'OAUTH',
  account_email: 'admin@duncit.com',
  accounts: 1,
  oauth_configured: true,
  redirect_uri: 'https://api.duncit.com/gmail/oauth/callback',
  ...over,
});

export const statusMock = (status: DriveStatus | null, fail?: string): MockedResponse => ({
  request: { query: GOOGLE_DRIVE_STATUS },
  result: fail ? failure(fail) : { data: { googleDriveStatus: { __typename: 'GoogleDriveStatus', ...status } } },
  maxUsageCount: MANY,
});

export const driveAccount = (over: Partial<DriveAccount> = {}): DriveAccount => ({
  id: 'acc1',
  email: 'admin@duncit.com',
  is_default: true,
  scopes: ['https://www.googleapis.com/auth/drive'],
  last_error: '',
  last_error_at: '',
  connected_at: '2026-12-01T10:00:00.000Z',
  updated_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

const typedAccount = (account: DriveAccount) => ({ __typename: 'GoogleDriveAccount', ...account });

export const accountsMock = (accounts: DriveAccount[], fail?: string): MockedResponse => ({
  request: { query: GOOGLE_DRIVE_ACCOUNTS },
  result: fail ? failure(fail) : { data: { googleDriveAccounts: accounts.map(typedAccount) } },
  maxUsageCount: MANY,
});

export const connectMock = (loginHint: string | null, url: string, fail?: string): MockedResponse => ({
  request: { query: START_GOOGLE_DRIVE_CONNECT, variables: { login_hint: loginHint } },
  result: fail ? failure(fail) : { data: { startGoogleDriveConnect: url } },
});

export const setDefaultMock = (account: string, accounts: DriveAccount[], fail?: string): MockedResponse => ({
  request: { query: SET_GOOGLE_DRIVE_DEFAULT, variables: { account } },
  result: fail ? failure(fail) : { data: { setGoogleDriveDefaultAccount: accounts.map(typedAccount) } },
});

export const disconnectMock = (accountId: string, fail?: string): MockedResponse => ({
  request: { query: DISCONNECT_GOOGLE_DRIVE, variables: { account_id: accountId } },
  result: fail ? failure(fail) : { data: { disconnectGoogleDriveAccount: true } },
});

export const sharedDrivesMock = (drives: { id: string; name: string }[] = []): MockedResponse => ({
  request: { query: GOOGLE_SHARED_DRIVES },
  result: { data: { googleSharedDrives: drives.map((drive) => ({ __typename: 'GoogleSharedDrive', ...drive })) } },
  maxUsageCount: MANY,
});

export const driveFile = (over: Partial<DriveFile> = {}): DriveFile => ({
  id: 'f1',
  name: 'Cake Canvas.mp4',
  kind: 'VIDEO',
  mime_type: 'video/mp4',
  size_bytes: 52_428_800,
  modified_at: '2026-09-30T12:00:00.000Z',
  created_at: '2026-09-30T11:00:00.000Z',
  owners: ['admin@duncit.com'],
  web_view_link: 'https://drive.google.com/file/d/f1/view',
  download_url: 'https://api.duncit.com/reels/media/token-f1',
  thumbnail_url: 'https://api.duncit.com/reels/thumb/token-f1',
  shared: false,
  can_share: true,
  width: 1080,
  height: 1920,
  duration_ms: 30_000,
  ...over,
});

export const searchMock = (input: DriveSearchInput, files: DriveFile[], options: { next?: string; incomplete?: boolean; fail?: string } = {}): MockedResponse => ({
  request: { query: GOOGLE_DRIVE_SEARCH, variables: { input } },
  result: options.fail
    ? failure(options.fail)
    : {
        data: {
          googleDriveSearch: {
            __typename: 'GoogleDriveSearchResult',
            files: files.map((file) => ({ __typename: 'GoogleDriveFile', ...file })),
            next_page_token: options.next ?? '',
            incomplete: options.incomplete ?? false,
          },
        },
      },
  maxUsageCount: MANY,
});

export const permission = (over: Partial<DrivePermission> = {}): DrivePermission => ({
  id: 'p1',
  type: 'user',
  role: 'owner',
  email: 'admin@duncit.com',
  domain: '',
  display_name: 'Duncit Admin',
  ...over,
});

export const permissionsMock = (file: string, permissions: DrivePermission[], fail?: string): MockedResponse => ({
  request: { query: GOOGLE_DRIVE_PERMISSIONS, variables: { file } },
  result: fail ? failure(fail) : { data: { googleDrivePermissions: permissions.map((item) => ({ __typename: 'GoogleDrivePermission', ...item })) } },
  maxUsageCount: MANY,
});

export const shareMock = (input: DriveShareInput, fail?: string): MockedResponse => ({
  request: { query: SHARE_GOOGLE_DRIVE_FILE, variables: { input } },
  result: fail ? failure(fail) : { data: { shareGoogleDriveFile: { __typename: 'GoogleDrivePermission', id: 'p9' } } },
});

export const unshareMock = (file: string, permissionId: string, fail?: string): MockedResponse => ({
  request: { query: REMOVE_GOOGLE_DRIVE_PERMISSION, variables: { file, permission_id: permissionId } },
  result: fail ? failure(fail) : { data: { removeGoogleDrivePermission: true } },
});

export const importMock = (file: string, outcome: { ok: boolean; error?: string } | null, fail?: string): MockedResponse => ({
  request: { query: IMPORT_GOOGLE_DRIVE_FILES, variables: { input: { files: [file] } } },
  result: fail
    ? failure(fail)
    : {
        data: {
          importGoogleDriveFilesToMediaLibrary: outcome
            ? [{ __typename: 'GoogleDriveImportOutcome', file_id: file, name: 'x', ok: outcome.ok, asset_id: outcome.ok ? 'asset1' : '', error: outcome.error ?? '' }]
            : [],
        },
      },
});

export const storageMock = (over: Record<string, unknown> = {}, fail?: string): MockedResponse => ({
  request: { query: GOOGLE_DRIVE_STORAGE },
  result: fail
    ? failure(fail)
    : {
        data: {
          googleDriveStorage: {
            __typename: 'GoogleDriveStorage',
            email: 'admin@duncit.com',
            display_name: 'Duncit Admin',
            limit_bytes: 100,
            usage_bytes: 95,
            drive_bytes: 80,
            trash_bytes: 5,
            ...over,
          },
        },
      },
  maxUsageCount: MANY,
});

export const statsMock = (input: { folder: string } | null, over: Record<string, unknown> = {}, fail?: string): MockedResponse => ({
  request: { query: GOOGLE_DRIVE_MEDIA_STATS, variables: { input } },
  result: fail
    ? failure(fail)
    : {
        data: {
          googleDriveMediaStats: {
            __typename: 'GoogleDriveStats',
            files: 975,
            total_bytes: 21_830_000_000,
            folders_scanned: 11,
            truncated: false,
            incomplete: false,
            scanned_at: '2026-12-06T10:00:00.000Z',
            by_kind: [
              { __typename: 'GoogleDriveKindStat', kind: 'VIDEO', count: 414, bytes: 21_830_000_000 },
              { __typename: 'GoogleDriveKindStat', kind: 'IMAGE', count: 561, bytes: 900_000 },
            ],
            ...over,
          },
        },
      },
});

export const duplicatesMock = (input: { folder: string } | null, fail?: string): MockedResponse => ({
  request: { query: GOOGLE_DRIVE_DUPLICATES, variables: { input } },
  result: fail
    ? failure(fail)
    : {
        data: {
          googleDriveDuplicates: {
            __typename: 'GoogleDriveDuplicates',
            files_scanned: 975,
            truncated: false,
            incomplete: false,
            total_groups: 1,
            wasted_bytes: 2048,
            groups: [
              {
                __typename: 'GoogleDriveDuplicateGroup',
                md5_checksum: 'abc',
                size_bytes: 2048,
                count: 2,
                wasted_bytes: 2048,
                files: [
                  { __typename: 'GoogleDriveFile', id: 'd1', name: 'Logo.png', web_view_link: 'https://drive.google.com/file/d/d1/view' },
                  { __typename: 'GoogleDriveFile', id: 'd2', name: 'Logo copy.png', web_view_link: 'https://drive.google.com/file/d/d2/view' },
                ],
              },
            ],
          },
        },
      },
});

export const diagnosticsMock = (checks: DriveCheck[], over: Record<string, unknown> = {}, fail?: string): MockedResponse => ({
  request: { query: GOOGLE_DRIVE_DIAGNOSTICS },
  result: fail
    ? failure(fail)
    : {
        data: {
          googleDriveDiagnostics: {
            __typename: 'GoogleDriveDiagnostics',
            checked_at: '2026-12-06T10:00:00.000Z',
            source: 'OAUTH',
            account_email: 'admin@duncit.com',
            checks: checks.map((check) => ({ __typename: 'GoogleDriveCheck', ...check })),
            ...over,
          },
        },
      },
  maxUsageCount: MANY,
});
