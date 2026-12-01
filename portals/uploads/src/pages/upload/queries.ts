import { gql } from '@apollo/client';
import type { MediaVisibility, StoredUpload, UploadLink, UploadsBucket, UploadsDiskUsage, UploadStorage } from '@duncit/gql-types';

/** A signed one-time link (10 min) to POST one file as multipart field `file` — for MCP clients, curl and scripts. */
export const CREATE_UPLOAD_LINK = gql`
  mutation CreateUploadLink(
    $folder: String
    $file_name: String
    $surface: String
    $mime_type: String
    $storage: UploadStorage
    $visibility: MediaVisibility
    $description: String
  ) {
    createUploadLink(
      folder: $folder
      file_name: $file_name
      surface: $surface
      mime_type: $mime_type
      storage: $storage
      visibility: $visibility
      description: $description
    ) {
      upload_url
      expires_at
      max_bytes
      curl_example
    }
  }
`;

/** The server fetches a public https URL and stores it where the page says. */
export const IMPORT_UPLOAD_FROM_URL = gql`
  mutation ImportUploadFromUrl(
    $url: String!
    $folder: String
    $file_name: String
    $storage: UploadStorage
    $visibility: MediaVisibility
    $description: String
  ) {
    importUploadFromUrl(
      url: $url
      folder: $folder
      file_name: $file_name
      storage: $storage
      visibility: $visibility
      description: $description
    ) {
      id
      public_url
      storage
      visibility
      file_name
      duplicate
    }
  }
`;

/** The VPS volume, and what the files kept there weigh. */
export const UPLOADS_STORAGE = gql`
  query UploadsStorage {
    uploadsDashboard(days: 1) {
      by_store {
        key
        files
        bytes
      }
      disk {
        total_bytes
        free_bytes
        used_by_media_bytes
        reserve_bytes
      }
    }
  }
`;

/** A stored file as this page shows it — the same fields the upload route answers with. */
export type StoredFile = Pick<StoredUpload, 'id' | 'public_url' | 'storage' | 'visibility' | 'file_name' | 'duplicate'>;

/** Where the page's next files are kept and who may open them. */
export interface KeepOptions {
  storage: UploadStorage;
  visibility: MediaVisibility;
  description: string;
}

export const DEFAULT_KEEP: KeepOptions = { storage: 'AUTO', visibility: 'PUBLIC', description: '' };

/** The options as the API takes them: a blank description is none. */
export const keepVariables = (keep: KeepOptions) => ({
  storage: keep.storage,
  visibility: keep.visibility,
  description: keep.description.trim() || null,
});

interface KeepVars {
  storage: UploadStorage;
  visibility: MediaVisibility;
  description: string | null;
}

export type CreatedUploadLink = Pick<UploadLink, 'upload_url' | 'expires_at' | 'max_bytes' | 'curl_example'>;

export interface CreateUploadLinkData {
  createUploadLink: CreatedUploadLink;
}

export interface CreateUploadLinkVars extends KeepVars {
  folder: string;
  file_name: string | null;
  surface: string;
  mime_type: string | null;
}

export interface ImportUploadData {
  importUploadFromUrl: StoredFile;
}

export interface ImportUploadVars extends KeepVars {
  url: string;
  folder: string;
  file_name: string | null;
}

export interface UploadsStorageData {
  uploadsDashboard: {
    by_store: Pick<UploadsBucket, 'key' | 'files' | 'bytes'>[];
    disk: Pick<UploadsDiskUsage, 'total_bytes' | 'free_bytes' | 'used_by_media_bytes' | 'reserve_bytes'>;
  };
}

/** The surface this console's uploads are attributed to. */
export const PORTALS_SURFACE = 'PORTALS';
/** Where a file goes when nobody names a folder (the server's own default). */
export const DEFAULT_FOLDER = 'uploads';
