import { gql } from '@apollo/client';

/** What a Media Library image is for (server mediaAsset.schema.ts MediaAssetKind). */
export type MediaAssetKind = 'LOGO' | 'BACKGROUND' | 'PHOTO' | 'STICKER';
/** UPLOAD: uploaded here. LINK: copied onto the CDN from a public link. */
export type MediaAssetSource = 'UPLOAD' | 'LINK';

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
  created_by_name: string;
  created_at: string | null;
}

export interface AddMediaAssetInput {
  name: string;
  kind: MediaAssetKind;
  url: string;
  tags: string[];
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
    created_by_name
    created_at
  }
`;

export const MEDIA_ASSETS_TABLE = gql`
  query MediaAssetsTable($query: TableQueryInput) {
    mediaAssetsTable(query: $query) {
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
