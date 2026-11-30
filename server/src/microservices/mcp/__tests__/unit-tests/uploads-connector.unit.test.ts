/**
 * The Uploads console on MCP: its own operations become `uploads_*` tools on
 * the uploads connector (and on Admin and Tech, which it moved from), the
 * upload operations it took over from Platform keep their names and are listed
 * there too, and deleting a file or running the backfill waits for the
 * person's yes. The SDL is the Uploads GraphQL contract.
 */
import { buildGraphQLTools } from '../../catalog/build';
import { isListedOn, listTools, refusalFor, type Viewer } from '../../catalog/visibility';
import { parseCallArgs, ToolInputError } from '../../execute/validate';
import { META_CONFIRM, META_REASON } from '../../mcp.constants';
import type { GraphQLTool } from '../../tools/tool.types';
import { FIXTURE_RESOLVERS, FIXTURE_TYPE_DEFS, MEMBER, READ_WRITE, settings, SUPER_ADMIN, user } from './fixtures';

const UPLOAD_TYPE_DEFS = /* GraphQL */ `
  type UploadedImage {
    url: String!
    fileId: String!
    thumbnailUrl: String
  }
  extend type Query {
    mediaOrganizerRuns(limit: Int): [String!]!
    videoCompressionJob(job_id: String!): String
  }
  extend type Mutation {
    getImagekitAuth(folder: String): String
    uploadImageToImagekit(fileBase64: String!, fileName: String!, folder: String): UploadedImage!
    importRemoteImageToImagekit(remoteUrl: String!, folder: String): UploadedImage!
    startMediaOrganizer(dry_run: Boolean!, url: String): String
    deleteMediaFiles(fileIds: [ID!]!): Int!
  }
`;

const UPLOAD_SETTING_TYPE_DEFS = /* GraphQL */ `
  enum UploadSurface {
    PORTALS
    MOBILE
    MWEB
  }
  extend type Query {
    allUploadSettings: [String!]!
  }
  extend type Mutation {
    updateUploadSettings(surface: UploadSurface!, max_image_mb: Int): String
  }
`;

const UPLOADED_FILE_TYPE_DEFS = /* GraphQL */ `
  enum MediaStore {
    IMAGEKIT
    VPS
  }
  type MediaActor {
    id: ID!
    name: String!
  }
  type UploadedFile {
    id: ID!
    store: MediaStore!
    url: String!
    file_id: String!
    file_name: String!
    folder: String!
    size_bytes: Float!
    uploaded_by: MediaActor
  }
  type UploadedFileEvent {
    id: ID!
    note: String!
    at: String!
  }
  type UploadedFileDetail {
    file: UploadedFile!
    events: [UploadedFileEvent!]!
  }
  type UploadedFilesTableResult {
    rows: [UploadedFile!]!
    total: Int!
  }
  type UploadsDashboard {
    total_files: Int!
    total_bytes: Float!
  }
  type UploadsBrowseResult {
    path: String!
    files: [UploadedFile!]!
  }
  type UploadLink {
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
    uploadedFilesTable(query: TableQueryInput): UploadedFilesTableResult!
    uploadedFile(id: ID!): UploadedFileDetail!
    uploadsDashboard(days: Int): UploadsDashboard!
    uploadsBrowse(path: String, store: MediaStore, search: String, limit: Int): UploadsBrowseResult!
  }
  extend type Mutation {
    createUploadLink(folder: String, file_name: String, surface: String): UploadLink!
    importUploadFromUrl(url: String!, folder: String, file_name: String): UploadedImage!
    deleteUploadedFile(id: ID!, reason: String!): UploadedFile!
    rescanUploadedFile(id: ID!): UploadedFile!
    backfillUploadedFiles: UploadsBackfillResult!
  }
`;

const built = buildGraphQLTools({
  typeDefsByModule: {
    ...FIXTURE_TYPE_DEFS,
    uploadTypeDefs: UPLOAD_TYPE_DEFS,
    uploadSettingTypeDefs: UPLOAD_SETTING_TYPE_DEFS,
    uploadedFileTypeDefs: UPLOADED_FILE_TYPE_DEFS,
  },
  resolvers: FIXTURE_RESOLVERS,
});
const catalog = { schema: built.schema, tools: built.tools, byName: new Map(built.tools.map((tool) => [tool.name, tool])), skipped: built.skipped };

const named = (name: string): GraphQLTool => {
  const found = built.tools.find((tool) => tool.name === name);
  if (!found) throw new Error(`no tool ${name}`);
  return found;
};
const viewer = (account = SUPER_ADMIN): Viewer => ({ user: account, scopes: READ_WRITE, settings: settings() });
const listedNames = (endpoint: string, account = SUPER_ADMIN) => listTools(catalog, endpoint, viewer(account)).map((tool) => tool.name).sort();

const UPLOADS_TOOLS = [
  'uploads_backfill_uploaded_files',
  'uploads_create_upload_link',
  'uploads_delete_uploaded_file',
  'uploads_import_upload_from_url',
  'uploads_rescan_uploaded_file',
  'uploads_uploaded_file',
  'uploads_uploaded_files_table',
  'uploads_uploads_browse',
  'uploads_uploads_dashboard',
];
const MOVED_PLATFORM_TOOLS = [
  'platform_all_upload_settings',
  'platform_get_imagekit_auth',
  'platform_import_remote_image_to_imagekit',
  'platform_media_organizer_runs',
  'platform_start_media_organizer',
  'platform_update_upload_settings',
  'platform_upload_image_to_imagekit',
  'platform_video_compression_job',
];

describe('the Uploads console’s own operations', () => {
  it('become uploads_* tools, none of them kept out of MCP', () => {
    expect(built.tools.filter((tool) => tool.category === 'uploads').map((tool) => tool.name).sort()).toEqual(UPLOADS_TOOLS);
    expect(built.skipped.filter((entry) => entry.module === 'uploadedFileTypeDefs')).toEqual([]);
  });

  it('reads without a reason, and writes with one', () => {
    for (const name of ['uploads_uploads_dashboard', 'uploads_uploads_browse', 'uploads_uploaded_files_table', 'uploads_uploaded_file']) {
      expect({ name, risk: named(name).risk, confirm: named(name).confirm }).toEqual({ name, risk: 'READ', confirm: false });
    }
    for (const name of ['uploads_create_upload_link', 'uploads_import_upload_from_url', 'uploads_rescan_uploaded_file']) {
      expect({ name, risk: named(name).risk, confirm: named(name).confirm }).toEqual({ name, risk: 'WRITE', confirm: false });
      expect(named(name).inputSchema.required).toContain(META_REASON);
    }
  });

  it('hands the person the upload link itself, since that is what the tool is for', () => {
    expect(named('uploads_create_upload_link').document.loc?.source.body).toMatch(/upload_url expires_at max_bytes curl_example/);
  });
});

describe('deleting a file and the ImageKit backfill', () => {
  it.each(['uploads_delete_uploaded_file', 'uploads_backfill_uploaded_files'])('%s is destructive and requires mcp_confirm', (name) => {
    expect(named(name)).toMatchObject({ risk: 'DESTRUCTIVE', confirm: true });
    expect(named(name).inputSchema.required).toEqual(expect.arrayContaining([META_REASON, META_CONFIRM]));
  });

  it('refuses to delete until the person said yes, then needs the reason the console asks for', () => {
    const remove = named('uploads_delete_uploaded_file');
    const refused = (() => {
      try {
        parseCallArgs(remove, { id: 'f1', reason: 'Duplicate upload', [META_REASON]: 'The user asked to delete it.' });
      } catch (error) {
        return error;
      }
      return null;
    })();
    expect(refused).toBeInstanceOf(ToolInputError);
    expect(refused).toMatchObject({ code: 'CONFIRMATION_REQUIRED' });
    expect(() => parseCallArgs(remove, { id: 'f1', [META_REASON]: 'The user asked to delete it.', [META_CONFIRM]: true })).toThrow(
      'Missing required parameter: reason.'
    );
    expect(parseCallArgs(remove, { id: 'f1', reason: 'Duplicate upload', [META_REASON]: 'The user asked.', [META_CONFIRM]: true }).toolArgs).toEqual({
      id: 'f1',
      reason: 'Duplicate upload',
    });
  });
});

describe('the uploads connector', () => {
  it('lists the Uploads tools and the upload operations it took over — nothing else of Platform', () => {
    expect(listedNames('uploads')).toEqual([...MOVED_PLATFORM_TOOLS, ...UPLOADS_TOOLS].sort());
    expect(listedNames('uploads')).not.toContain('platform_delete_media_files');
  });

  it('keeps each moved operation’s Platform name and still lists it on Admin and Tech', () => {
    const upload = named('platform_upload_image_to_imagekit');
    expect({ category: upload.category, alsoIn: upload.alsoIn }).toEqual({ category: 'platform', alsoIn: ['uploads'] });
    for (const endpoint of ['admin', 'tech', 'uploads']) expect(isListedOn(upload, endpoint)).toBe(true);
    expect(isListedOn(upload, 'marketing')).toBe(false);
  });

  it('is served on Admin and Tech as well, and never on a member connector', () => {
    const dashboard = named('uploads_uploads_dashboard');
    for (const endpoint of ['admin', 'tech', 'uploads']) expect(isListedOn(dashboard, endpoint)).toBe(true);
    for (const endpoint of ['app', 'partners', 'marketing', 'finance']) expect(isListedOn(dashboard, endpoint)).toBe(false);
  });

  it('opens for an uploads manager, who sees every Uploads tool there', () => {
    expect(listedNames('uploads', user(['MCP_USER', 'UPLOADS_MANAGER']))).toEqual(expect.arrayContaining(UPLOADS_TOOLS));
  });

  it('shows a member nothing, and refuses them the tools through the gateway too', () => {
    expect(listedNames('uploads', MEMBER)).toEqual([]);
    expect(refusalFor(named('uploads_create_upload_link'), viewer(MEMBER))).toBe('NO_PORTAL_ACCESS');
  });
});
