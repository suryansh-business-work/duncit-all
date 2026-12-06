import gql from 'graphql-tag';

/**
 * The Google Drive manager. It works AS the default connected Google account
 * (Accounts), reaching everything that person can open — My Drive, Shared
 * with me and their Shared Drives — or, with none connected, as Duncit's Drive
 * service account, which reaches only what is shared with it. Reel Studio and
 * the Media Library read Drive as the same identity, so a folder found here can
 * be handed straight to a reel. Every field is also an MCP tool.
 */
export const googleDriveTypeDefs = gql`
  "What a Drive file is."
  enum GoogleDriveKind {
    FOLDER
    VIDEO
    IMAGE
    AUDIO
    PDF
    "A Google Doc."
    DOCUMENT
    "A Google Sheet."
    SPREADSHEET
    "A Google Slides file."
    PRESENTATION
    "Anything else. Cannot be searched for."
    OTHER
  }

  "Who a file is shared with."
  enum GoogleDriveShareType {
    "One person, by email."
    USER
    "A Google Group, by its email."
    GROUP
    "Everyone signed in with an address on a domain."
    DOMAIN
    "Anyone with the link. Never as WRITER."
    ANYONE
  }

  "What they may do with it."
  enum GoogleDriveShareRole {
    READER
    COMMENTER
    WRITER
  }

  "Who Drive is reached as."
  enum GoogleDriveIdentitySource {
    "The default connected Google account: everything that person can open in Drive."
    OAUTH
    "The service account in Tech › Environment: only what is shared with its address."
    SERVICE_ACCOUNT
  }

  "Where a search looks."
  enum GoogleDriveSearchScope {
    "Everywhere the identity can see (the default)."
    ALL
    "The top level of the identity's own My Drive."
    MY_DRIVE
    "What other people shared with the identity."
    SHARED_WITH_ME
  }

  enum GoogleDriveCheckStatus {
    PASS
    WARN
    FAIL
    "Not run because an earlier check failed."
    SKIPPED
  }

  "Whether the server can reach Google Drive, and as whom."
  type GoogleDriveStatus {
    configured: Boolean!
    "The service account in Tech › Environment; '' when none. Drive is reached as it only while source is SERVICE_ACCOUNT: then share a file or folder with it (Viewer to read and download, Editor to rename, move, share or trash)."
    service_account_email: String!
    "OAUTH: as the default connected Google account. SERVICE_ACCOUNT: as the service account."
    source: GoogleDriveIdentitySource!
    "The address Drive is reached as right now. A file or folder must be open to this address."
    account_email: String!
    "How many Google accounts are connected."
    accounts: Int!
    "Whether a Google OAuth client is set up, so accounts can be connected."
    oauth_configured: Boolean!
    "The redirect URI the Google OAuth client must list."
    redirect_uri: String!
  }

  "A Google account connected with Connect with Google."
  type GoogleDriveAccount {
    id: ID!
    email: String!
    "Every Drive call signs in as the default account. With none, as the service account."
    is_default: Boolean!
    "The access the person granted."
    scopes: [String!]!
    "Why Google last refused to refresh access; empty while it works. Reconnect to fix."
    last_error: String!
    "ISO 8601; empty while it works."
    last_error_at: String!
    "ISO 8601."
    connected_at: String!
    "ISO 8601."
    updated_at: String!
  }

  type GoogleDriveFile {
    id: ID!
    name: String!
    mime_type: String!
    kind: GoogleDriveKind!
    description: String!
    size_bytes: Float!
    "ISO 8601."
    created_at: String!
    "ISO 8601."
    modified_at: String!
    "The folders it is in."
    parent_ids: [String!]!
    "Where a person opens it in Google Drive."
    web_view_link: String!
    """
    A link that downloads the file for a few hours, no sign-in needed. Empty for
    a folder and for Google Docs, Sheets and Slides, which are opened at
    web_view_link instead.
    """
    download_url: String!
    "A preview frame for a video or picture, signed like download_url; empty for everything else."
    thumbnail_url: String!
    "Drive's MD5 of the bytes; equal sums mean identical files. Empty for folders and Google Docs, Sheets and Slides."
    md5_checksum: String!
    starred: Boolean!
    trashed: Boolean!
    shared: Boolean!
    "The Shared Drive it is in; empty for My Drive files."
    shared_drive_id: String!
    "Owner emails."
    owners: [String!]!
    "What the identity Drive is reached as may do with it."
    can_edit: Boolean!
    can_rename: Boolean!
    can_share: Boolean!
    can_trash: Boolean!
    can_move: Boolean!
    can_copy: Boolean!
    can_download: Boolean!
    "Videos only; 0 while Drive is still measuring."
    duration_ms: Int!
    width: Int!
    height: Int!
  }

  type GoogleDriveSearchResult {
    files: [GoogleDriveFile!]!
    "Pass it back as page_token for the next page; empty on the last page."
    next_page_token: String!
    "True when Drive could not search everywhere this time; narrow the search."
    incomplete: Boolean!
  }

  type GoogleDrivePermission {
    id: ID!
    "USER, GROUP, DOMAIN or ANYONE."
    type: String!
    "OWNER, ORGANIZER, FILEORGANIZER, WRITER, COMMENTER or READER."
    role: String!
    email: String!
    domain: String!
    display_name: String!
  }

  type GoogleSharedDrive {
    id: ID!
    name: String!
  }

  "Every filter is optional and they all apply together. With none, the newest files come first."
  input GoogleDriveSearchInput {
    "Words in the name or inside the file. Results are then sorted by relevance."
    text: String
    "Part of the name."
    name: String
    "Only this kind; OTHER is refused."
    kind: GoogleDriveKind
    "Only what is directly in this folder: a folder link or id. With nothing else, it lists the folder."
    folder: String
    "Only this Shared Drive (its id from googleSharedDrives)."
    shared_drive_id: String
    "true for starred files only, false for the rest."
    starred: Boolean
    "true lists the trash instead (what can be restored). Default false."
    in_trash: Boolean
    "Only files changed after this ISO 8601 date and time."
    modified_after: String
    "1 to 100; 50 when not given."
    page_size: Int
    "next_page_token from the page before, for the next page."
    page_token: String
    "ALL (default), MY_DRIVE or SHARED_WITH_ME. MY_DRIVE and SHARED_WITH_ME cannot be combined with folder or shared_drive_id."
    scope: GoogleDriveSearchScope
  }

  input GoogleDriveShareInput {
    "A file or folder link, or its id."
    file: String!
    "Who it is shared with."
    type: GoogleDriveShareType!
    "What they may do: view (READER), comment (COMMENTER) or edit (WRITER)."
    role: GoogleDriveShareRole!
    "For USER and GROUP."
    email: String
    "For DOMAIN, such as duncit.com."
    domain: String
    "Email the person about it (USER and GROUP only). Default true."
    notify: Boolean
    "Words for that email."
    message: String
  }

  "One file found by a folder tree walk."
  type GoogleDriveTreeEntry {
    file: GoogleDriveFile!
    "The folders between the walked folder and this file's folder, joined with ' / '; empty for files directly in it."
    path: String!
    "0 for files directly in the walked folder."
    depth: Int!
  }

  type GoogleDriveTreePage {
    entries: [GoogleDriveTreeEntry!]!
    "Folders fully read in this stretch."
    folders_read: Int!
    "Pass it back as cursor for the rest; empty when every file below the folder has been listed."
    next_cursor: String!
    "Sub-folders deeper than max_depth that were not opened."
    skipped_folders: Int!
  }

  input GoogleDriveFolderTreeInput {
    "The folder to walk: a folder link or id."
    folder: String!
    "Only this kind (FOLDER lists the folders themselves); every file when not given."
    kind: GoogleDriveKind
    "About how many entries to return in this stretch, 1 to 1000; 200 when not given. A stretch can hold up to 200 more, because a Drive page is never cut in half."
    max_files: Int
    "How many folder levels to go down, 1 to 20; 10 when not given."
    max_depth: Int
    "Also list the sub-folders themselves. Default false."
    include_folders: Boolean
    "next_cursor from the stretch before, to carry on."
    cursor: String
  }

  "What a stats or duplicates run reads: one folder tree, one Shared Drive, or (neither given) everything the identity can see."
  input GoogleDriveScanInput {
    "A folder link or id: it and every folder below it."
    folder: String
    "Only this Shared Drive (its id from googleSharedDrives)."
    shared_drive_id: String
    "Only this kind; every file when not given."
    kind: GoogleDriveKind
  }

  type GoogleDriveKindStat {
    kind: GoogleDriveKind!
    count: Int!
    bytes: Float!
  }

  type GoogleDriveStats {
    "Files counted (folders are not files)."
    files: Int!
    total_bytes: Float!
    "Folders read; 0 when everything was searched at once."
    folders_scanned: Int!
    "Per kind; kinds with no files are left out."
    by_kind: [GoogleDriveKindStat!]!
    "True when the run stopped at its limit (25,000 files or 2,000 folders) before reading everything."
    truncated: Boolean!
    "True when Drive said its search could not cover everything."
    incomplete: Boolean!
    "ISO 8601."
    scanned_at: String!
  }

  "Files with identical bytes (same MD5 and size)."
  type GoogleDriveDuplicateGroup {
    md5_checksum: String!
    size_bytes: Float!
    count: Int!
    "Bytes freed by keeping one copy."
    wasted_bytes: Float!
    files: [GoogleDriveFile!]!
  }

  type GoogleDriveDuplicates {
    "Biggest waste first."
    groups: [GoogleDriveDuplicateGroup!]!
    "Groups found, before max_groups cut the list."
    total_groups: Int!
    "Bytes freed by keeping one copy in every group found."
    wasted_bytes: Float!
    files_scanned: Int!
    truncated: Boolean!
    incomplete: Boolean!
  }

  type GoogleDriveStorage {
    source: GoogleDriveIdentitySource!
    "Who Google says the identity is."
    email: String!
    display_name: String!
    "0 when the account's storage has no limit."
    limit_bytes: Float!
    usage_bytes: Float!
    "Of usage_bytes, what Drive files take."
    drive_bytes: Float!
    "Of usage_bytes, what the Drive trash takes."
    trash_bytes: Float!
  }

  type GoogleDriveCheck {
    "oauth_client, service_account, accounts, scope, identity, reach, token, drive_api or listing."
    key: String!
    status: GoogleDriveCheckStatus!
    detail: String!
    "What to do; empty when nothing is needed."
    fix: String!
  }

  type GoogleDriveDiagnostics {
    "ISO 8601."
    checked_at: String!
    source: GoogleDriveIdentitySource!
    account_email: String!
    checks: [GoogleDriveCheck!]!
  }

  input GoogleDriveUploadInput {
    "The public https link of the file to upload. Private and internal addresses are refused; the size cap is the Upload Settings one for its kind."
    url: String!
    "The folder to put it in: a folder link or id."
    folder: String!
    "The file's name in Drive; taken from the link when not given."
    name: String
    "A description for the file in Drive."
    description: String
  }

  input GoogleDriveImportInput {
    "Up to 10 Google Drive file links or ids: pictures, videos or sound files."
    files: [String!]!
    "The Media Library folder to file them in (its id); the top level when not given."
    folder_id: String
    "The library kind for pictures (LOGO, BACKGROUND, PHOTO or STICKER; PHOTO when not given). Videos and sound files are always VIDEO and AUDIO."
    kind: MediaAssetKind
    "Where the copies are kept: AUTO (default), IMAGEKIT or VPS."
    storage: UploadStorage
  }

  "What happened to one file of an import."
  type GoogleDriveImportOutcome {
    file_id: String!
    name: String!
    ok: Boolean!
    "The new Media Library file's id when ok."
    asset_id: String!
    "Why it was not imported; empty when ok."
    error: String!
  }

  extend type Query {
    "Every Google account connected to the Drive manager, the default first."
    googleDriveAccounts: [GoogleDriveAccount!]!
    "The top level of the identity's own My Drive, newest first."
    googleDriveMyDrive(
      "Only this kind."
      kind: GoogleDriveKind
      "1 to 100; 50 when not given."
      page_size: Int
      "next_page_token from the page before."
      page_token: String
    ): GoogleDriveSearchResult!
    "What other people shared with the identity, newest first."
    googleDriveSharedWithMe(
      "Only this kind."
      kind: GoogleDriveKind
      "1 to 100; 50 when not given."
      page_size: Int
      "next_page_token from the page before."
      page_token: String
    ): GoogleDriveSearchResult!
    "Every file below a folder — all sub-folders and all pages — a stretch at a time: follow next_cursor until it is empty."
    googleDriveFolderTree(
      "The folder, and how far to go."
      input: GoogleDriveFolderTreeInput!
    ): GoogleDriveTreePage!
    "How many videos, pictures, sound files and documents there are, and how much they weigh, in a folder tree, a Shared Drive or everything."
    googleDriveMediaStats(
      "What to count; everything when left out."
      input: GoogleDriveScanInput
    ): GoogleDriveStats!
    "Files that are byte-for-byte the same, in a folder tree, a Shared Drive or everything."
    googleDriveDuplicates(
      "Where to look; everywhere when left out."
      input: GoogleDriveScanInput
      "How many groups to return, 1 to 200; 50 when not given."
      max_groups: Int
    ): GoogleDriveDuplicates!
    "The identity's Google storage: limit, used, Drive and trash."
    googleDriveStorage: GoogleDriveStorage!
    "Every check of the Drive connection, each with what to do when it fails."
    googleDriveDiagnostics: GoogleDriveDiagnostics!
    "Whether Drive is connected, and as whom."
    googleDriveStatus: GoogleDriveStatus!
    "Search, or list a folder, across everything the identity can open (scope narrows it to My Drive or Shared with me)."
    googleDriveSearch(
      "The filters; leave it out for the newest files."
      input: GoogleDriveSearchInput
    ): GoogleDriveSearchResult!
    "One file or folder."
    googleDriveFile(
      "A file or folder link, or its id."
      file: String!
    ): GoogleDriveFile!
    "Who a file or folder is shared with."
    googleDrivePermissions(
      "A file or folder link, or its id."
      file: String!
    ): [GoogleDrivePermission!]!
    "Every Shared Drive the identity is a member of."
    googleSharedDrives: [GoogleSharedDrive!]!
  }

  extend type Mutation {
    "Google's consent screen for connecting (or reconnecting) a Google account. Open the returned link in a browser and sign in; the browser comes back to Marketing › Google Drive."
    startGoogleDriveConnect(
      "The Google address to pre-fill, e.g. to reconnect it."
      login_hint: String
    ): String!
    "Who every Drive call signs in as from now on — the Drive manager, Reel Studio and the Media Library alike."
    setGoogleDriveDefaultAccount(
      "A connected account's id (from googleDriveAccounts), or SERVICE_ACCOUNT for the Tech portal's service account."
      account: String!
    ): [GoogleDriveAccount!]!
    "Removes a connected Google account and withdraws Duncit's access at Google. When it was the default, Drive goes back to the service account."
    disconnectGoogleDriveAccount(
      "The account's id from googleDriveAccounts."
      account_id: ID!
    ): Boolean!
    "Uploads the file behind a public https link into a Drive folder. Large files are streamed in chunks."
    uploadGoogleDriveFile(
      "The link, the folder, and the name."
      input: GoogleDriveUploadInput!
    ): GoogleDriveFile!
    "Copies Drive pictures, videos and sound files into the Marketing Media Library, one by one; each answer says whether it worked."
    importGoogleDriveFilesToMediaLibrary(
      "The files, the library folder and the kind."
      input: GoogleDriveImportInput!
    ): [GoogleDriveImportOutcome!]!
    "A new folder inside parent."
    createGoogleDriveFolder(
      "The new folder's name."
      name: String!
      "The folder to make it in: a folder link or id."
      parent: String!
    ): GoogleDriveFile!
    "A new name for a file or folder."
    renameGoogleDriveFile(
      "A file or folder link, or its id."
      file: String!
      "The new name."
      name: String!
    ): GoogleDriveFile!
    "Out of every folder it is in, into to_folder."
    moveGoogleDriveFile(
      "A file or folder link, or its id."
      file: String!
      "Where it goes: a folder link or id."
      to_folder: String!
    ): GoogleDriveFile!
    """
    A copy of a file (not a folder). As the service account, Google may refuse
    outside a Shared Drive because a service account owns no storage.
    """
    copyGoogleDriveFile(
      "A file link, or its id."
      file: String!
      "The copy's name; Google names it 'Copy of …' when not given."
      name: String
      "Where the copy goes: a folder link or id; the same folder when not given."
      to_folder: String
    ): GoogleDriveFile!
    "Gives a person, a group, a domain or anyone with the link access to a file or folder."
    shareGoogleDriveFile(
      "Who, and what they may do."
      input: GoogleDriveShareInput!
    ): GoogleDrivePermission!
    "Takes one person's or link's access away. Never the owner's."
    removeGoogleDrivePermission(
      "A file or folder link, or its id."
      file: String!
      "The access to take away: its id from googleDrivePermissions."
      permission_id: String!
    ): Boolean!
    "Into the Drive trash, where it can be restored for 30 days."
    trashGoogleDriveFile(
      "A file or folder link, or its id."
      file: String!
    ): GoogleDriveFile!
    "Back out of the trash."
    restoreGoogleDriveFile(
      "A file or folder link, or its id."
      file: String!
    ): GoogleDriveFile!
  }
`;
