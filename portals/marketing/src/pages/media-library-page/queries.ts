import { gql } from '@apollo/client';

/** What a Media Library file is for (server mediaAsset.schema.ts MediaAssetKind). */
export type MediaAssetKind = 'LOGO' | 'BACKGROUND' | 'PHOTO' | 'STICKER' | 'VIDEO' | 'AUDIO';
/** UPLOAD: uploaded here. LINK: copied from a public link. DRIVE: copied from a Google Drive file. */
export type MediaAssetSource = 'UPLOAD' | 'LINK' | 'DRIVE';
/** Where a file is kept. */
export type MediaStore = 'IMAGEKIT' | 'VPS';
/** Where a new file goes: AUTO keeps small files on ImageKit and large ones on the VPS. */
export type MediaStorageChoice = 'AUTO' | MediaStore;
/** LIBRARY holds library files; DRIVE shows a linked Google Drive folder, read live. */
export type MediaFolderSource = 'LIBRARY' | 'DRIVE';

/** One Media Library image, with only the fields the screens show. */
export interface MediaAsset {
  id: string;
  name: string;
  kind: MediaAssetKind;
  url: string;
  thumbnail_url: string;
  mime: string;
  width: number;
  height: number;
  size_bytes: number;
  tags: string[];
  source: MediaAssetSource;
  source_url: string;
  folder_id: string | null;
  storage: MediaStore;
  created_by_name: string;
  created_at: string | null;
}

/** One Media Library folder. */
export interface MediaFolder {
  id: string;
  name: string;
  parent_id: string | null;
  source: MediaFolderSource;
  storage: MediaStorageChoice;
  drive_folder_id: string;
  drive_url: string;
  file_count: number;
  folder_count: number;
}

/** One folder's place in the library: itself (null at the top), the way to it, and its sub-folders. */
export interface MediaLibraryBrowse {
  folder: MediaFolder | null;
  path: Pick<MediaFolder, 'id' | 'name'>[];
  folders: MediaFolder[];
}

export interface MediaFolderInput {
  name: string;
  source?: MediaFolderSource;
  parent_id?: string | null;
  storage?: MediaStorageChoice | null;
  drive_url?: string | null;
}

export interface AddMediaAssetInput {
  name: string;
  kind: MediaAssetKind;
  url: string;
  tags: string[];
  folder_id: string | null;
  storage: MediaStorageChoice;
}

export interface UpdateMediaAssetInput {
  name: string;
  kind: MediaAssetKind;
  tags: string[];
}

export const MEDIA_ASSET_FIELDS = gql`
  fragment MediaAssetFields on MediaAsset {
    id
    name
    kind
    url
    thumbnail_url
    mime
    width
    height
    size_bytes
    tags
    source
    source_url
    folder_id
    storage
    created_by_name
    created_at
  }
`;

export const MEDIA_ASSETS_TABLE = gql`
  query MediaAssetsTable($query: TableQueryInput, $folder_id: ID, $storage: MediaStore) {
    mediaAssetsTable(query: $query, folder_id: $folder_id, storage: $storage) {
      rows {
        ...MediaAssetFields
      }
      total
      page
      page_size
    }
  }
  ${MEDIA_ASSET_FIELDS}
`;

/** One image by id — the thumbnails of the images a banner already uses. */
export const MEDIA_ASSET = gql`
  query MediaAsset($id: ID!) {
    mediaAsset(id: $id) {
      id
      name
      kind
      thumbnail_url
    }
  }
`;

export const ADD_MEDIA_ASSET = gql`
  mutation AddMediaAsset($input: AddMediaAssetInput!) {
    addMediaAsset(input: $input) {
      ...MediaAssetFields
    }
  }
  ${MEDIA_ASSET_FIELDS}
`;

export const UPDATE_MEDIA_ASSET = gql`
  mutation UpdateMediaAsset($id: ID!, $input: UpdateMediaAssetInput!) {
    updateMediaAsset(id: $id, input: $input) {
      ...MediaAssetFields
    }
  }
  ${MEDIA_ASSET_FIELDS}
`;

export const DELETE_MEDIA_ASSET = gql`
  mutation DeleteMediaAsset($id: ID!) {
    deleteMediaAsset(id: $id)
  }
`;

/** The value of `folder_id` that lists the files at the top of the library, outside every folder. */
export const ROOT_FOLDER = 'ROOT';

export const MEDIA_FOLDER_FIELDS = gql`
  fragment MediaFolderFields on MediaFolder {
    id
    name
    parent_id
    source
    storage
    drive_folder_id
    drive_url
    file_count
    folder_count
  }
`;

export const MEDIA_LIBRARY_BROWSE = gql`
  query MediaLibraryBrowse($folder_id: ID) {
    mediaLibraryBrowse(folder_id: $folder_id) {
      folder {
        ...MediaFolderFields
      }
      path {
        id
        name
      }
      folders {
        ...MediaFolderFields
      }
    }
  }
  ${MEDIA_FOLDER_FIELDS}
`;

export const CREATE_MEDIA_FOLDER = gql`
  mutation CreateMediaFolder($input: CreateMediaFolderInput!) {
    createMediaFolder(input: $input) {
      ...MediaFolderFields
    }
  }
  ${MEDIA_FOLDER_FIELDS}
`;

export const UPDATE_MEDIA_FOLDER = gql`
  mutation UpdateMediaFolder($id: ID!, $input: UpdateMediaFolderInput!) {
    updateMediaFolder(id: $id, input: $input) {
      ...MediaFolderFields
    }
  }
  ${MEDIA_FOLDER_FIELDS}
`;

export const DELETE_MEDIA_FOLDER = gql`
  mutation DeleteMediaFolder($id: ID!) {
    deleteMediaFolder(id: $id)
  }
`;

export const MOVE_MEDIA_ASSETS = gql`
  mutation MoveMediaAssets($input: MoveMediaAssetsInput!) {
    moveMediaAssets(input: $input)
  }
`;

/** A Drive library folder's files, read live (the same shape the Reel Studio's Drive shelf reads). */
export const MEDIA_LIBRARY_DRIVE_FOLDER = gql`
  query MediaLibraryDriveFolder($folder_id: ID!, $drive_folder_id: String) {
    mediaLibraryDriveFolder(folder_id: $folder_id, drive_folder_id: $drive_folder_id) {
      id
      name
      truncated
      entries {
        id
        name
        mime_type
        kind
        size_bytes
        duration_ms
        width
        height
        thumbnail_url
      }
    }
  }
`;

export const MEDIA_LIBRARY_DRIVE_STATUS = gql`
  query MediaLibraryDriveStatus {
    mediaLibraryDriveStatus {
      configured
      service_account_email
      source
      account_email
    }
  }
`;
