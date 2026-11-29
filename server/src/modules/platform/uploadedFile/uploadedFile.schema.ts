export const uploadedFileTypeDefs = /* GraphQL */ `
  "Where a file is kept: the ImageKit CDN, or the VPS media store for files over ImageKit's 20 MiB ceiling."
  enum MediaStore {
    IMAGEKIT
    VPS
  }

  enum MediaKind {
    IMAGE
    VIDEO
    AUDIO
    DOCUMENT
    ARCHIVE
    OTHER
  }

  enum MediaFileStatus {
    ACTIVE
    DELETED
  }

  "How a file came in."
  enum MediaFileSource {
    UPLOAD
    IMPORT
    REEL_EXPORT
    APP_BUILD
    MCP
    BACKFILL
  }

  enum MediaFileAction {
    UPLOADED
    IMPORTED
    DELETED
    BACKFILLED
    RESCANNED
  }

  "A person on a file's record, by id and current display name."
  type MediaActor {
    id: ID!
    name: String!
  }

  "The latest AI Monitoring check of a file (images only)."
  type MediaFileScan {
    "PENDING, COMPLETED, FAILED or SKIPPED."
    status: String!
    "PENDING, LOW, MEDIUM or HIGH."
    risk: String!
    "NONE, ALLOWED, FLAGGED or BLOCKED."
    action: String!
    summary: String!
    model: String!
    duration_ms: Int!
    checked_at: String
  }

  "One uploaded file and who put it there, when and from where."
  type UploadedFile {
    id: ID!
    store: MediaStore!
    kind: MediaKind!
    status: MediaFileStatus!
    source: MediaFileSource!
    url: String!
    "ImageKit's fileId, or vps:<name> / app-builds/<name> / reel-exports/<name> on the VPS."
    file_id: String!
    file_name: String!
    folder: String!
    mime_type: String!
    size_bytes: Float!
    width: Int
    height: Int
    "PORTALS, MOBILE, MWEB, MCP, SYSTEM, or empty when unknown."
    surface: String!
    "Host the request came from (admin.duncit.com, MOBILE app, mcp, ci); empty when unknown."
    origin: String!
    uploaded_by: MediaActor
    deleted_by: MediaActor
    deleted_at: String
    delete_reason: String
    created_at: String!
    "AI audit: latest AI Monitoring scan for this url (images only); null = not scanned."
    scan: MediaFileScan
  }

  "One thing that happened to a file."
  type UploadedFileEvent {
    id: ID!
    action: MediaFileAction!
    actor: MediaActor
    origin: String!
    surface: String!
    note: String!
    at: String!
  }

  type UploadedFileDetail {
    file: UploadedFile!
    "Oldest first."
    events: [UploadedFileEvent!]!
  }

  type UploadedFilesTableResult {
    rows: [UploadedFile!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type UploadsBucket {
    key: String!
    files: Int!
    bytes: Float!
  }

  type UploadsDayPoint {
    "yyyy-MM-dd in the admin's time zone."
    date: String!
    uploads: Int!
    deletes: Int!
    bytes: Float!
  }

  type UploadsUploaderStat {
    user: MediaActor!
    files: Int!
    bytes: Float!
  }

  "The volume the VPS media store lives on."
  type UploadsDiskUsage {
    total_bytes: Float!
    free_bytes: Float!
    "Bytes held by ACTIVE files recorded on the VPS store."
    used_by_media_bytes: Float!
    "What every store keeps free: max(5 GiB, 10% of the volume)."
    reserve_bytes: Float!
  }

  "Latest AI check of each image uploaded in the window."
  type UploadsScanStats {
    pending: Int!
    low: Int!
    medium: Int!
    high: Int!
    not_scanned: Int!
  }

  type UploadsDashboard {
    "ACTIVE files, all time."
    total_files: Int!
    total_bytes: Float!
    deleted_files: Int!
    by_store: [UploadsBucket!]!
    by_kind: [UploadsBucket!]!
    by_surface: [UploadsBucket!]!
    by_source: [UploadsBucket!]!
    "Every day of the window, zero-filled."
    by_day: [UploadsDayPoint!]!
    "Most files uploaded in the window."
    top_uploaders: [UploadsUploaderStat!]!
    disk: UploadsDiskUsage!
    scan: UploadsScanStats!
  }

  type UploadsFolder {
    name: String!
    path: String!
    "Files at or below this folder."
    files: Int!
    bytes: Float!
  }

  type UploadsBrowseResult {
    path: String!
    folders: [UploadsFolder!]!
    "Files directly in the folder, newest first."
    files: [UploadedFile!]!
    total_files: Int!
  }

  type UploadLink {
    "POST one file to this URL as multipart field file. Single use."
    upload_url: String!
    expires_at: String!
    max_bytes: Float!
    curl_example: String!
  }

  type UploadsBackfillResult {
    scanned: Int!
    added: Int!
  }

  extend type Query {
    "Uploads portal: every recorded file (server-side table). Filters: store, kind, status, source, surface, folder, uploaded_by, created_at between."
    uploadedFilesTable(query: TableQueryInput): UploadedFilesTableResult!
    "Uploads portal: one file with its full history."
    uploadedFile(id: ID!): UploadedFileDetail!
    "Uploads portal: the dashboard. days defaults to 30, clamped to 1..365."
    uploadsDashboard(days: Int): UploadsDashboard!
    "Uploads portal: a folder view over the records. path defaults to /, limit to 200 (max 500)."
    uploadsBrowse(path: String, store: MediaStore, search: String, limit: Int): UploadsBrowseResult!
  }

  extend type Mutation {
    "Signed one-time link (10 min) to POST one file as multipart field file — for MCP clients, curl and scripts. Any signed-in user (same as getImagekitAuth)."
    createUploadLink(folder: String, file_name: String, surface: String): UploadLink!
    "Server fetches a public https URL (SSRF-safe: https only, public IPs only, every redirect re-checked, size cap = Upload Settings) and stores it (ImageKit, or VPS when > 20 MiB). UPLOADS write roles."
    importUploadFromUrl(url: String!, folder: String, file_name: String): UploadedImage!
    "Uploads portal: delete a file from its store and mark its record DELETED with the reason. UPLOADS write roles."
    deleteUploadedFile(id: ID!, reason: String!): UploadedFile!
    "Uploads portal: run the AI image check again (images only). UPLOADS write roles."
    rescanUploadedFile(id: ID!): UploadedFile!
    "UPLOADS write roles (SUPER_ADMIN, UPLOADS_MANAGER): page through the ImageKit Media API and add a BACKFILL record for every file not yet recorded (idempotent by file_id)."
    backfillUploadedFiles: UploadsBackfillResult!
  }
`;
