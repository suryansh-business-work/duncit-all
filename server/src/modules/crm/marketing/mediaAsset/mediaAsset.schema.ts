import gql from 'graphql-tag';

export const mediaAssetTypeDefs = gql`
  """
  What a Media Library image is for. LOGO: a brand, venue, host or sponsor
  logo, best as a PNG with a transparent background. BACKGROUND: a picture
  laid under the whole banner. PHOTO: a picture placed where the banner style
  puts its photo. STICKER: a small cut-out laid on top, like a badge or a
  festive mark, best as a PNG with a transparent background. VIDEO: a clip
  for reels. AUDIO: a sound file (music, a voice) for reels. Banners take only
  the four picture kinds.
  """
  enum MediaAssetKind {
    LOGO
    BACKGROUND
    PHOTO
    STICKER
    VIDEO
    AUDIO
  }

  "UPLOAD: uploaded in the Marketing console. LINK: copied into the media store from a public link. DRIVE: copied into the media store from a Google Drive file."
  enum MediaAssetSource {
    UPLOAD
    LINK
    DRIVE
  }

  "LIBRARY: a folder of library files kept in the media store. DRIVE: a Google Drive folder, listed live from Drive and never copied."
  enum MediaFolderSource {
    LIBRARY
    DRIVE
  }

  "One file in the Marketing Media Library, kept in the Duncit media store (ImageKit or the VPS): pictures for banners, videos and sound for reels."
  type MediaAsset {
    id: ID!
    name: String!
    kind: MediaAssetKind!
    "The file in the media store."
    url: String!
    "A small preview, for lists and pickers. Empty for a sound file, and for a video kept on the VPS."
    thumbnail_url: String!
    "The file's real type, e.g. image/png, video/mp4, audio/mpeg."
    mime: String!
    "0 for a sound file, or a video whose frame size is not known."
    width: Int!
    height: Int!
    "0 when not known (a video uploaded before files were recorded)."
    size_bytes: Int!
    tags: [String!]!
    source: MediaAssetSource!
    "The public or Google Drive link it was copied from; empty for an upload."
    source_url: String!
    "The library folder it is filed in; null at the top level."
    folder_id: ID
    "Where the file is kept: IMAGEKIT or VPS."
    storage: MediaStore!
    created_by_name: String!
    created_at: String
    updated_at: String
  }

  "A folder in the Media Library."
  type MediaFolder {
    id: ID!
    name: String!
    "The folder it sits in; null at the top level."
    parent_id: ID
    source: MediaFolderSource!
    "LIBRARY: where files added to it are kept unless the person picks otherwise (AUTO: ImageKit up to 20 MB, the VPS above). DRIVE: always AUTO."
    storage: UploadStorage!
    "DRIVE: the Google Drive folder id. Empty for a library folder."
    drive_folder_id: String!
    "DRIVE: the link it was made from. Empty for a library folder."
    drive_url: String!
    "Live library files directly in it (always 0 for a Drive folder)."
    file_count: Int!
    "Folders directly in it."
    folder_count: Int!
    created_by_name: String!
    created_at: String
    updated_at: String
  }

  "Where a folder sits and what folders it holds."
  type MediaLibraryBrowse {
    "The folder asked for; null for the top level."
    folder: MediaFolder
    "Its ancestors, top first, then the folder itself. Empty at the top level."
    path: [MediaFolder!]!
    "The folders in it, by name."
    folders: [MediaFolder!]!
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
    The file: an address in the Duncit media store (what the console upload
    returns), a Google Drive file link (shared with Duncit's Drive account), or
    a public https link. It must be the kind's family: a picture kind takes a
    PNG, JPEG, WebP or GIF of at most 10 MB, VIDEO a video, AUDIO a sound file,
    each up to the Upload Settings size. Anything not already in the media store
    is copied there.
    """
    url: String!
    "Up to 10 tags of up to 30 characters each."
    tags: [String!]
    "The library folder to file it in (a LIBRARY folder, never a Drive one); null or absent for the top level."
    folder_id: ID
    "Where a copied file is kept: AUTO, IMAGEKIT (up to 20 MB) or VPS. Absent: the folder's own choice, else AUTO."
    storage: UploadStorage
  }

  input UpdateMediaAssetInput {
    "1 to 80 characters."
    name: String!
    kind: MediaAssetKind!
    "Up to 10 tags of up to 30 characters each."
    tags: [String!]!
    "Another LIBRARY folder to file it in, or null for the top level. Absent: it stays where it is."
    folder_id: ID
  }

  input MoveMediaAssetsInput {
    "1 to 100 library file ids."
    ids: [ID!]!
    "The LIBRARY folder to file them in; null for the top level."
    folder_id: ID
  }

  input CreateMediaFolderInput {
    "1 to 60 characters, no slash; unique among the folders beside it."
    name: String!
    "The LIBRARY folder to make it in; null or absent for the top level. Folders go at most 6 deep."
    parent_id: ID
    source: MediaFolderSource!
    "LIBRARY only: where files added to it are kept — AUTO (the default), IMAGEKIT or VPS."
    storage: UploadStorage
    "DRIVE only, required there: a Google Drive folder link or id, shared with Duncit's Drive account (mediaLibraryDriveStatus gives its address)."
    drive_url: String
  }

  input UpdateMediaFolderInput {
    "1 to 60 characters, no slash; unique among the folders beside it."
    name: String!
    "LIBRARY only: AUTO, IMAGEKIT or VPS. Absent: unchanged. Files already in it stay where they are kept."
    storage: UploadStorage
    "DRIVE only: another Google Drive folder link. Absent or empty: unchanged."
    drive_url: String
  }

  extend type Query {
    """
    Every file in the Media Library, newest first. Filters: kind, source,
    created_at; search matches the name and the tags. folder_id narrows it to
    one folder (ROOT: files in no folder); storage to IMAGEKIT or VPS.
    """
    mediaAssetsTable(
      "Paging, sorting, search and filters."
      query: TableQueryInput
      "One folder's files (a folder id), ROOT for files in no folder; absent for every file."
      folder_id: ID
      "Only files kept on IMAGEKIT or on the VPS; absent for both."
      storage: MediaStore
    ): MediaAssetTablePage!
    "One Media Library file."
    mediaAsset("A Media Library file id (from marketing_media_assets_table)." id: ID!): MediaAsset!
    "A Media Library folder (folder_id) or the top level (absent): where it sits and the folders in it. Its files come from mediaAssetsTable with the same folder_id."
    mediaLibraryBrowse("The folder to open; absent for the top level." folder_id: ID): MediaLibraryBrowse!
    "One Media Library folder."
    mediaFolder("A Media Library folder id (from mediaLibraryBrowse)." id: ID!): MediaFolder!
    """
    What a DRIVE folder holds right now in Google Drive: videos, pictures,
    sound files and sub-folders. drive_folder_id opens one of its sub-folders.
    Nothing is copied; add a file to the library with addMediaAsset and its
    Drive link, or to a reel with addReelDriveAssets.
    """
    mediaLibraryDriveFolder(
      "A DRIVE folder of the library."
      folder_id: ID!
      "A sub-folder inside it (an id from an earlier listing); absent for the linked folder itself."
      drive_folder_id: String
    ): ReelDriveFolder!
    "Whether Duncit's Google Drive account is set up, and the address to share Drive folders and files with."
    mediaLibraryDriveStatus: ReelDriveStatus!
  }

  extend type Mutation {
    "Add a file to the Media Library (marketing editors and managers)."
    addMediaAsset("The file and where to file and keep it." input: AddMediaAssetInput!): MediaAsset!
    "Rename a Media Library file, file it under another kind or folder, or change its tags."
    updateMediaAsset("A Media Library file id (from marketing_media_assets_table)." id: ID!, "Its new name, kind, tags and folder." input: UpdateMediaAssetInput!): MediaAsset!
    "File several Media Library files in one folder; answers how many moved."
    moveMediaAssets("The files and the folder." input: MoveMediaAssetsInput!): Int!
    """
    Remove a file from the Media Library. Banners and reels already made with
    it keep it; it is no longer offered for new ones.
    """
    deleteMediaAsset("A Media Library file id (from marketing_media_assets_table)." id: ID!): Boolean!
    "Make a Media Library folder: a LIBRARY folder, or a DRIVE folder from a Google Drive folder link."
    createMediaFolder("The new folder." input: CreateMediaFolderInput!): MediaFolder!
    "Rename a folder, change a library folder's store or a Drive folder's link."
    updateMediaFolder("A Media Library folder id (from mediaLibraryBrowse)." id: ID!, "Its new name, store or Drive link." input: UpdateMediaFolderInput!): MediaFolder!
    """
    Remove an EMPTY folder (move or remove its files and folders first). A
    Drive folder is only unlinked: nothing changes in Google Drive.
    """
    deleteMediaFolder("A Media Library folder id (from mediaLibraryBrowse)." id: ID!): Boolean!
  }
`;
