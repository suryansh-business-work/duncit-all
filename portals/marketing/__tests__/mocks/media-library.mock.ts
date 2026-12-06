import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import {
  CREATE_MEDIA_FOLDER,
  DELETE_MEDIA_FOLDER,
  MEDIA_ASSETS_TABLE,
  MEDIA_LIBRARY_BROWSE,
  MEDIA_LIBRARY_DRIVE_FOLDER,
  MEDIA_LIBRARY_DRIVE_STATUS,
  MOVE_MEDIA_ASSETS,
  ROOT_FOLDER,
  UPDATE_MEDIA_FOLDER,
  type MediaAsset,
  type MediaFolder,
  type MediaFolderInput,
  type MediaLibraryBrowse,
} from '../../src/pages/media-library-page/queries';
import type { ReelDriveEntry, ReelDriveFolder } from '../../src/pages/reels/types';

/** Fixtures and Apollo mocks for Media Library folders, Drive folders and moving files, shaped like the server's mediaAsset schema. */

export const makeFolder = (over: Partial<MediaFolder> = {}): MediaFolder => ({
  id: 'f1',
  name: 'Diwali',
  parent_id: null,
  source: 'LIBRARY',
  storage: 'AUTO',
  drive_folder_id: '',
  drive_url: '',
  file_count: 3,
  folder_count: 1,
  ...over,
});

const typedFolder = (folder: MediaFolder) => ({ __typename: 'MediaFolder', ...folder });

/** A place in the library; read again on every refetch, so it serves as often as asked. */
export const browseMock = (folderId: string | null, browse: Partial<MediaLibraryBrowse> = {}, fail?: string): MockedResponse => ({
  request: { query: MEDIA_LIBRARY_BROWSE, variables: { folder_id: folderId } },
  result: fail
    ? { errors: [new GraphQLError(fail)] }
    : {
        data: {
          mediaLibraryBrowse: {
            __typename: 'MediaLibraryBrowse',
            folder: browse.folder ? typedFolder(browse.folder) : null,
            path: (browse.path ?? []).map((crumb) => ({ __typename: 'MediaFolder', ...crumb })),
            folders: (browse.folders ?? []).map(typedFolder),
          },
        },
      },
  maxUsageCount: 20,
});

export const createFolderMock = (input: MediaFolderInput, saved: MediaFolder, fail?: string): MockedResponse => ({
  request: { query: CREATE_MEDIA_FOLDER, variables: { input } },
  result: fail ? { errors: [new GraphQLError(fail)] } : { data: { createMediaFolder: typedFolder(saved) } },
});

export const updateFolderMock = (id: string, input: MediaFolderInput, saved: MediaFolder): MockedResponse => ({
  request: { query: UPDATE_MEDIA_FOLDER, variables: { id, input } },
  result: { data: { updateMediaFolder: typedFolder(saved) } },
});

export const deleteFolderMock = (id: string, fail?: string): MockedResponse => ({
  request: { query: DELETE_MEDIA_FOLDER, variables: { id } },
  result: fail ? { errors: [new GraphQLError(fail)] } : { data: { deleteMediaFolder: true } },
});

export const moveMock = (ids: string[], folderId: string | null, fail?: string): MockedResponse => ({
  request: { query: MOVE_MEDIA_ASSETS, variables: { input: { ids, folder_id: folderId } } },
  result: fail ? { errors: [new GraphQLError(fail)] } : { data: { moveMediaAssets: ids.length } },
});

/** Drive as the service account, or, given an address, as that connected Google account. */
export const driveStatusMock = (configured: boolean, oauthEmail = ''): MockedResponse => ({
  request: { query: MEDIA_LIBRARY_DRIVE_STATUS },
  result: {
    data: {
      mediaLibraryDriveStatus: {
        __typename: 'ReelDriveStatus',
        configured,
        service_account_email: configured ? 'reels@duncit.iam.gserviceaccount.com' : '',
        source: oauthEmail ? 'OAUTH' : 'SERVICE_ACCOUNT',
        account_email: oauthEmail,
      },
    },
  },
  maxUsageCount: 20,
});

export const driveEntry = (over: Partial<ReelDriveEntry> = {}): ReelDriveEntry => ({
  id: 'd1',
  name: 'Lamp shoot.mp4',
  mime_type: 'video/mp4',
  kind: 'VIDEO',
  size_bytes: 1024,
  duration_ms: 4000,
  width: 1080,
  height: 1920,
  thumbnail_url: '',
  ...over,
});

export const libraryDriveMock = (folderId: string, driveFolderId: string, entries: ReelDriveEntry[], fail?: string): MockedResponse => {
  const folder: ReelDriveFolder = { id: driveFolderId, name: 'Shoot', truncated: false, entries };
  return {
    request: { query: MEDIA_LIBRARY_DRIVE_FOLDER, variables: { folder_id: folderId, drive_folder_id: driveFolderId } },
    result: fail
      ? { errors: [new GraphQLError(fail)] }
      : { data: { mediaLibraryDriveFolder: { __typename: 'ReelDriveFolder', ...folder, entries: entries.map((entry) => ({ __typename: 'ReelDriveEntry', ...entry })) } } },
    maxUsageCount: 20,
  };
};

/** One folder's files as the Reel Studio shelf asks for them: newest first, 50 at a time, maybe searched. */
export const libraryFilesMock = (folderId: string | null, rows: MediaAsset[], opts: { total?: number; search?: string | null; fail?: string } = {}): MockedResponse => ({
  request: {
    query: MEDIA_ASSETS_TABLE,
    variables: { query: { search: opts.search ?? null, page: 1, page_size: 50, sort_by: 'created_at', sort_dir: 'desc' }, folder_id: folderId ?? ROOT_FOLDER },
  },
  result: opts.fail
    ? { errors: [new GraphQLError(opts.fail)] }
    : { data: { mediaAssetsTable: { __typename: 'MediaAssetTablePage', rows: rows.map((row) => ({ __typename: 'MediaAsset', ...row })), total: opts.total ?? rows.length, page: 1, page_size: 50 } } },
  maxUsageCount: 20,
});
