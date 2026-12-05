import gql from 'graphql-tag';

/**
 * The Google Drive manager. It works on what is shared with Duncit's Drive
 * service account (the same one Reel Studio reads footage with), so a folder
 * found here can be handed straight to a reel. Every field is also an MCP tool.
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

  "Whether the server can reach Google Drive, and the address files must be shared with."
  type GoogleDriveStatus {
    configured: Boolean!
    "Share a file or folder with this address: Viewer to read and download, Editor to rename, move, share or trash."
    service_account_email: String!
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
    starred: Boolean!
    trashed: Boolean!
    shared: Boolean!
    "The Shared Drive it is in; empty for My Drive files."
    shared_drive_id: String!
    "Owner emails."
    owners: [String!]!
    "What the Duncit service account may do with it."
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

  extend type Query {
    "Whether Drive is connected, and the address to share files with."
    googleDriveStatus: GoogleDriveStatus!
    "Search, or list a folder, across everything shared with the Duncit Drive account."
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
    "The Shared Drives the Duncit Drive account is a member of."
    googleSharedDrives: [GoogleSharedDrive!]!
  }

  extend type Mutation {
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
    A copy of a file (not a folder). Outside a Shared Drive, Google may refuse
    because the service account cannot own files.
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
