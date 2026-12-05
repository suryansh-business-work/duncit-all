export const uploadedFileTypeDefs = /* GraphQL */ `
  "Where a file is kept: the ImageKit CDN, or the VPS media store."
  enum MediaStore {
    IMAGEKIT
    VPS
  }

  "Where to keep a new file. AUTO: ImageKit up to 20 MB, the VPS above. VPS: always the VPS, whatever the size. IMAGEKIT: always ImageKit (up to 20 MB)."
  enum UploadStorage {
    AUTO
    VPS
    IMAGEKIT
  }

  "Who may open a file. PUBLIC: anyone with the link. PRIVATE: nobody without a short-lived signed link."
  enum MediaVisibility {
    PUBLIC
    PRIVATE
  }

  enum UploadSessionStatus {
    OPEN
    PROCESSING
    COMPLETED
    FAILED
    CANCELLED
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
    "The same file was uploaded again and this copy was returned instead."
    DUPLICATE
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
    "The permanent https link; null for a private or deleted file."
    public_url: String
    visibility: MediaVisibility!
    description: String!
    "sha-256 of the file as it was sent; empty for files recorded before checksums were taken."
    checksum_sha256: String!
    "ImageKit's fileId, or vps:<name> / vps-private:<name> / app-builds/<name> / reel-exports/<name> on the VPS."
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

  "A file stored by a managed upload: a link, content, an import or a finished chunked upload."
  type StoredUpload {
    "The file's id in the Uploads console (uploadedFile)."
    id: ID!
    "Its id in the store that keeps it."
    file_id: String!
    "The permanent https link, open to anyone: use this as the file's address. Null for a PRIVATE file."
    public_url: String
    storage: MediaStore!
    visibility: MediaVisibility!
    file_name: String!
    mime_type: String!
    size_bytes: Float!
    folder: String!
    description: String!
    checksum_sha256: String!
    "A picture's width in pixels; null for anything else."
    width: Int
    "A picture's height in pixels; null for anything else."
    height: Int
    "True when this exact file was already stored there, and that copy is the one returned."
    duplicate: Boolean!
    "Whether Instagram and Facebook publishing can take public_url."
    social_media_ready: Boolean!
    created_at: String!
    url: String! @deprecated(reason: "Use public_url.")
    fileId: String! @deprecated(reason: "Use file_id.")
    thumbnailUrl: String
  }

  "A one-time link or a chunked upload, and what became of it."
  type UploadSession {
    upload_id: ID!
    status: UploadSessionStatus!
    file_name: String!
    folder: String!
    storage: UploadStorage!
    visibility: MediaVisibility!
    total_chunks: Int!
    received_chunks: Int!
    "Parts still to send (the first 100)."
    missing_chunks: [Int!]!
    received_bytes: Float!
    "The most one part may weigh once decoded."
    max_chunk_bytes: Int!
    "The most the whole file may weigh; the admin's Upload Settings may hold it lower."
    max_bytes: Float!
    expires_at: String!
    error: String
    "The stored file, once COMPLETED."
    file: StoredUpload
  }

  "A link that opens one file."
  type UploadedFileAccessLink {
    url: String!
    "When a private file's link stops working; null for a public file."
    expires_at: String
  }

  type UploadLink {
    "Ask uploadSession(upload_id) afterwards for the stored file and its public_url."
    upload_id: ID!
    storage: UploadStorage!
    visibility: MediaVisibility!
    "POST one file to this URL as multipart field file. Single use. It is the way IN, never the file's address: the reply (and uploadSession) carries public_url."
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
    "Uploads portal: every recorded file (server-side table). Filters: store, kind, status, source, surface, visibility, folder, uploaded_by, created_at between."
    uploadedFilesTable(query: TableQueryInput): UploadedFilesTableResult!
    "Uploads portal: one file with its full history."
    uploadedFile(id: ID!): UploadedFileDetail!
    "Uploads portal: the dashboard. days defaults to 30, clamped to 1..365."
    uploadsDashboard(days: Int): UploadsDashboard!
    "Uploads portal: a folder view over the records. path defaults to /, limit to 200 (max 500)."
    uploadsBrowse(path: String, store: MediaStore, search: String, limit: Int): UploadsBrowseResult!
    "Your own upload link or chunked upload: its status, the parts still missing and, once COMPLETED, the stored file with its public_url."
    uploadSession(upload_id: ID!): UploadSession!
    "A link that opens one file: permanent for a public file, signed and good for 10 minutes for a private one. UPLOADS read roles."
    uploadedFileAccessLink(id: ID!): UploadedFileAccessLink!
  }

  extend type Mutation {
    "Signed one-time link (10 min) to POST one file as multipart field file — for curl, scripts and clients that can reach the internet. Any signed-in user for AUTO + PUBLIC (same as getImagekitAuth); choosing a store or PRIVATE needs the UPLOADS write roles. storage: AUTO | VPS | IMAGEKIT. visibility: PUBLIC | PRIVATE."
    createUploadLink(
      folder: String
      file_name: String
      surface: String
      mime_type: String
      storage: UploadStorage
      visibility: MediaVisibility
      description: String
    ): UploadLink!
    "Store one file sent as base64 (up to about 10 MB decoded; startChunkedUpload for more). The content is checked against its name and type. UPLOADS write roles."
    uploadFileContent(
      file_base64: String!
      file_name: String!
      mime_type: String
      folder: String
      storage: UploadStorage
      visibility: MediaVisibility
      description: String
    ): StoredUpload!
    "Open an upload that is sent in parts (up to 300 MB in all). Send each with uploadFileChunk, then completeChunkedUpload. Expires after 2 hours. UPLOADS write roles."
    startChunkedUpload(
      file_name: String!
      total_chunks: Int!
      mime_type: String
      folder: String
      storage: UploadStorage
      visibility: MediaVisibility
      description: String
      "sha-256 of the whole file, checked when it is completed."
      checksum_sha256: String
    ): UploadSession!
    "One part as base64, numbered from 0, in any order; sending a part again replaces it. Each part is decoded on its own, so cut the FILE into parts and encode each one. UPLOADS write roles."
    uploadFileChunk(upload_id: ID!, chunk_index: Int!, chunk_base64: String!): UploadSession!
    "Join the parts and store the file. Safe to call again: it answers with the same file. UPLOADS write roles."
    completeChunkedUpload(upload_id: ID!): StoredUpload!
    "Stop a chunked upload and remove the parts sent so far. UPLOADS write roles."
    cancelChunkedUpload(upload_id: ID!): UploadSession!
    "Server fetches a public https URL (SSRF-safe: https only, public IPs only, every redirect re-checked, size cap = Upload Settings) and stores it where storage says (AUTO by default). UPLOADS write roles."
    importUploadFromUrl(
      url: String!
      folder: String
      file_name: String
      storage: UploadStorage
      visibility: MediaVisibility
      description: String
    ): StoredUpload!
    "Uploads portal: delete a file from its store and mark its record DELETED with the reason. UPLOADS write roles."
    deleteUploadedFile(id: ID!, reason: String!): UploadedFile!
    "Uploads portal: run the AI image check again (images only). UPLOADS write roles."
    rescanUploadedFile(id: ID!): UploadedFile!
    "UPLOADS write roles (SUPER_ADMIN, UPLOADS_MANAGER): page through the ImageKit Media API and add a BACKFILL record for every file not yet recorded (idempotent by file_id)."
    backfillUploadedFiles: UploadsBackfillResult!
  }
`;
