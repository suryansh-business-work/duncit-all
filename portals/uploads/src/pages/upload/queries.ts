import { gql } from '@apollo/client';
import type { UploadedImage, UploadLink } from '@duncit/gql-types';

/** A signed one-time link (10 min) to POST one file as multipart field `file` — for MCP clients, curl and scripts. */
export const CREATE_UPLOAD_LINK = gql`
  mutation CreateUploadLink($folder: String, $file_name: String, $surface: String) {
    createUploadLink(folder: $folder, file_name: $file_name, surface: $surface) {
      upload_url
      expires_at
      max_bytes
      curl_example
    }
  }
`;

/** The server fetches a public https URL and stores it (ImageKit, or the VPS store over 20 MiB). */
export const IMPORT_UPLOAD_FROM_URL = gql`
  mutation ImportUploadFromUrl($url: String!, $folder: String, $file_name: String) {
    importUploadFromUrl(url: $url, folder: $folder, file_name: $file_name) {
      url
      fileId
    }
  }
`;

export type CreatedUploadLink = Pick<UploadLink, 'upload_url' | 'expires_at' | 'max_bytes' | 'curl_example'>;

export interface CreateUploadLinkData {
  createUploadLink: CreatedUploadLink;
}

export interface CreateUploadLinkVars {
  folder: string;
  file_name: string | null;
  surface: string;
}

export interface ImportUploadData {
  importUploadFromUrl: Pick<UploadedImage, 'url' | 'fileId'>;
}

export interface ImportUploadVars {
  url: string;
  folder: string;
  file_name: string | null;
}

/** The surface this console's uploads are attributed to. */
export const PORTALS_SURFACE = 'PORTALS';
/** Where a file goes when nobody names a folder (the server's own default). */
export const DEFAULT_FOLDER = 'uploads';
