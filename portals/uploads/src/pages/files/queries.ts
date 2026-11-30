import { gql } from '@apollo/client';
import type { MediaActor, MediaFileScan, MediaStore, UploadedFile, UploadsFolder } from '@duncit/gql-types';

/**
 * One file as both views list it — the table's row and the file manager's
 * card. The details drawer asks for the rest (`uploadedFile`).
 */
export const UPLOADED_FILE_ROW = gql`
  fragment UploadedFileRow on UploadedFile {
    id
    store
    kind
    status
    source
    url
    visibility
    file_name
    folder
    mime_type
    size_bytes
    surface
    origin
    created_at
    uploaded_by {
      id
      name
    }
    scan {
      risk
    }
  }
`;

/** The Table view: every recorded file, newest first (DUNCIT TABLE CONTRACT). */
export const UPLOADED_FILES_TABLE = gql`
  ${UPLOADED_FILE_ROW}
  query UploadedFilesTable($query: TableQueryInput) {
    uploadedFilesTable(query: $query) {
      total
      page
      page_size
      rows {
        ...UploadedFileRow
      }
    }
  }
`;

/** The File manager view: one folder's sub-folders and files, optionally one store and a name search. */
export const UPLOADS_BROWSE = gql`
  ${UPLOADED_FILE_ROW}
  query UploadsBrowse($path: String, $store: MediaStore, $search: String) {
    uploadsBrowse(path: $path, store: $store, search: $search) {
      path
      total_files
      folders {
        name
        path
        files
        bytes
      }
      files {
        ...UploadedFileRow
      }
    }
  }
`;

export type FileRow = Pick<
  UploadedFile,
  | 'id'
  | 'store'
  | 'kind'
  | 'status'
  | 'source'
  | 'url'
  | 'visibility'
  | 'file_name'
  | 'folder'
  | 'mime_type'
  | 'size_bytes'
  | 'surface'
  | 'origin'
  | 'created_at'
> & {
  uploaded_by?: Pick<MediaActor, 'id' | 'name'> | null;
  scan?: Pick<MediaFileScan, 'risk'> | null;
};

/** Whether a file can be drawn from its URL: a deleted one is gone, and a private one's URL opens nothing on its own. */
export const isOpenPicture = (row: Pick<FileRow, 'status' | 'visibility'>): boolean => row.status === 'ACTIVE' && row.visibility === 'PUBLIC';

export type BrowseFolder = Pick<UploadsFolder, 'name' | 'path' | 'files' | 'bytes'>;

export interface BrowseData {
  uploadsBrowse: { path: string; total_files: number; folders: BrowseFolder[]; files: FileRow[] };
}

export interface BrowseVars {
  path: string;
  store: MediaStore | null;
  search: string | null;
}
