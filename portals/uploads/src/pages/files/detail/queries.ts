import { gql } from '@apollo/client';
import type { MediaActor, MediaFileScan, UploadedFile, UploadedFileAccessLink, UploadedFileEvent } from '@duncit/gql-types';

/** The details drawer: every field of one file, its AI audit and its history. */
export const UPLOADED_FILE = gql`
  query UploadedFile($id: ID!) {
    uploadedFile(id: $id) {
      file {
        id
        store
        kind
        status
        source
        url
        public_url
        visibility
        description
        checksum_sha256
        file_id
        file_name
        folder
        mime_type
        size_bytes
        width
        height
        surface
        origin
        created_at
        uploaded_by {
          id
          name
        }
        deleted_by {
          id
          name
        }
        deleted_at
        delete_reason
        scan {
          status
          risk
          action
          summary
          model
          duration_ms
          checked_at
        }
      }
      events {
        id
        action
        actor {
          id
          name
        }
        origin
        surface
        note
        at
      }
    }
  }
`;

/** A link that opens one file: signed and short-lived for a private one. UPLOADS read roles. */
export const UPLOADED_FILE_ACCESS = gql`
  query UploadedFileAccess($id: ID!) {
    uploadedFileAccessLink(id: $id) {
      url
      expires_at
    }
  }
`;

/** Delete one file (from its store too), with the reason the history keeps. UPLOADS write roles. */
export const DELETE_UPLOADED_FILE = gql`
  mutation DeleteUploadedFile($id: ID!, $reason: String!) {
    deleteUploadedFile(id: $id, reason: $reason) {
      id
      status
    }
  }
`;

/** Run the AI audit on one image again. UPLOADS write roles. */
export const RESCAN_UPLOADED_FILE = gql`
  mutation RescanUploadedFile($id: ID!) {
    rescanUploadedFile(id: $id) {
      id
    }
  }
`;

type Actor = Pick<MediaActor, 'id' | 'name'>;

export type FileScan = Pick<MediaFileScan, 'status' | 'risk' | 'action' | 'summary' | 'model' | 'duration_ms' | 'checked_at'>;

export type FileDetail = Pick<
  UploadedFile,
  | 'id'
  | 'store'
  | 'kind'
  | 'status'
  | 'source'
  | 'url'
  | 'public_url'
  | 'visibility'
  | 'description'
  | 'checksum_sha256'
  | 'file_id'
  | 'file_name'
  | 'folder'
  | 'mime_type'
  | 'size_bytes'
  | 'width'
  | 'height'
  | 'surface'
  | 'origin'
  | 'created_at'
  | 'deleted_at'
  | 'delete_reason'
> & {
  uploaded_by?: Actor | null;
  deleted_by?: Actor | null;
  scan?: FileScan | null;
};

export type FileEvent = Pick<UploadedFileEvent, 'id' | 'action' | 'origin' | 'surface' | 'note' | 'at'> & {
  actor?: Actor | null;
};

export interface FileDetailData {
  uploadedFile: { file: FileDetail; events: FileEvent[] } | null;
}

export interface FileAccessData {
  uploadedFileAccessLink: Pick<UploadedFileAccessLink, 'url' | 'expires_at'>;
}

export interface DeleteFileVars {
  id: string;
  reason: string;
}
