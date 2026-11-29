import gql from 'graphql-tag';

export const mediaAssetTypeDefs = gql`
  """
  What a Media Library image is for. LOGO: a brand, venue, host or sponsor
  logo, best as a PNG with a transparent background. BACKGROUND: a picture
  laid under the whole banner. PHOTO: a picture placed where the banner style
  puts its photo. STICKER: a small cut-out laid on top, like a badge or a
  festive mark, best as a PNG with a transparent background.
  """
  enum MediaAssetKind {
    LOGO
    BACKGROUND
    PHOTO
    STICKER
  }

  "UPLOAD: uploaded in the Marketing console. LINK: copied onto the Duncit CDN from a public image link."
  enum MediaAssetSource {
    UPLOAD
    LINK
  }

  "One image in the Marketing Media Library, kept on the Duncit CDN, for banners."
  type MediaAsset {
    id: ID!
    name: String!
    kind: MediaAssetKind!
    "The image on the Duncit CDN."
    url: String!
    "A small preview of the image, for lists and pickers."
    thumbnail_url: String!
    "image/png, image/jpeg, image/webp or image/gif."
    mime: String!
    width: Int!
    height: Int!
    size_bytes: Int!
    tags: [String!]!
    source: MediaAssetSource!
    "The public link it was copied from; empty for an upload."
    source_url: String!
    created_by_name: String!
    created_at: String
    updated_at: String
  }

  type MediaAssetTablePage {
    rows: [MediaAsset!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input AddMediaAssetInput {
    "1 to 80 characters."
    name: String!
    kind: MediaAssetKind!
    """
    The image: an address on the Duncit CDN (what the console upload returns),
    or a public https link to a PNG, JPEG, WebP or GIF of at most 10 MB, which
    is copied onto the Duncit CDN.
    """
    url: String!
    "Up to 10 tags of up to 30 characters each."
    tags: [String!]
  }

  input UpdateMediaAssetInput {
    "1 to 80 characters."
    name: String!
    kind: MediaAssetKind!
    "Up to 10 tags of up to 30 characters each."
    tags: [String!]!
  }

  extend type Query {
    """
    Every image in the Media Library, newest first. Filters: kind, source,
    created_at; search matches the name and the tags.
    """
    mediaAssetsTable(query: TableQueryInput): MediaAssetTablePage!
    "One Media Library image."
    mediaAsset(id: ID!): MediaAsset!
  }

  extend type Mutation {
    "Add an image to the Media Library (marketing editors and managers)."
    addMediaAsset(input: AddMediaAssetInput!): MediaAsset!
    "Rename a Media Library image, file it under another kind or change its tags."
    updateMediaAsset(id: ID!, input: UpdateMediaAssetInput!): MediaAsset!
    """
    Remove an image from the Media Library. Banners already made with it keep
    their picture; it is no longer offered for new ones.
    """
    deleteMediaAsset(id: ID!): Boolean!
  }
`;
