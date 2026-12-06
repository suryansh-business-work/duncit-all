/**
 * The Google Drive tools against the REAL catalog: every Drive operation is a
 * Marketing tool, next to Reel Studio; the changes that hand a file to someone
 * or take it away wait for a yes; every argument is described; and the rule an
 * agent is told names only tools that exist.
 */
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import type { JsonSchema } from '../../catalog/json-schema';
import { needsConfirmation, riskOf } from '../../catalog/risk';
import { isListedOn } from '../../catalog/visibility';
import { GATEWAY_ENDPOINT, META_PARAMS } from '../../mcp.constants';
import { GOOGLE_DRIVE_RULE } from '../../server/drive-rules';
import { instructionsFor } from '../../server/mcp.server';
import { findPrompt } from '../../server/prompts';
import type { GraphQLTool } from '../../tools/tool.types';

registerCatalogSource({ typeDefsByModule, resolvers });
const catalog = getCatalog().tools;
const tools = catalog.flatMap((tool): GraphQLTool[] =>
  tool.source === 'graphql' && tool.module === 'googleDriveTypeDefs' ? [tool] : []
);
const byField = new Map(tools.map((tool) => [tool.field, tool]));
const names = new Set(catalog.map((tool) => tool.name));

const undescribed = (schema: JsonSchema, path = ''): string[] =>
  Object.entries(schema.properties ?? {}).flatMap(([name, property]) => {
    if ((META_PARAMS as readonly string[]).includes(name)) return [];
    const here = `${path}${name}`;
    const inner = undescribed(property, `${here}.`);
    return property.description ? inner : [here, ...inner];
  });

describe('every Drive operation', () => {
  it('is a Marketing tool with a name an agent can guess', () => {
    expect(Object.fromEntries(tools.map((tool) => [tool.field, tool.name]))).toEqual({
      googleDriveStatus: 'marketing_google_drive_status',
      googleDriveSearch: 'marketing_google_drive_search',
      googleDriveFile: 'marketing_google_drive_file',
      googleDrivePermissions: 'marketing_google_drive_permissions',
      googleSharedDrives: 'marketing_google_shared_drives',
      createGoogleDriveFolder: 'marketing_create_google_drive_folder',
      renameGoogleDriveFile: 'marketing_rename_google_drive_file',
      moveGoogleDriveFile: 'marketing_move_google_drive_file',
      copyGoogleDriveFile: 'marketing_copy_google_drive_file',
      shareGoogleDriveFile: 'marketing_share_google_drive_file',
      removeGoogleDrivePermission: 'marketing_remove_google_drive_permission',
      trashGoogleDriveFile: 'marketing_trash_google_drive_file',
      restoreGoogleDriveFile: 'marketing_restore_google_drive_file',
      googleDriveAccounts: 'marketing_google_drive_accounts',
      googleDriveMyDrive: 'marketing_google_drive_my_drive',
      googleDriveSharedWithMe: 'marketing_google_drive_shared_with_me',
      googleDriveFolderTree: 'marketing_google_drive_folder_tree',
      googleDriveMediaStats: 'marketing_google_drive_media_stats',
      googleDriveDuplicates: 'marketing_google_drive_duplicates',
      googleDriveStorage: 'marketing_google_drive_storage',
      googleDriveDiagnostics: 'marketing_google_drive_diagnostics',
      startGoogleDriveConnect: 'marketing_start_google_drive_connect',
      setGoogleDriveDefaultAccount: 'marketing_set_google_drive_default_account',
      disconnectGoogleDriveAccount: 'marketing_disconnect_google_drive_account',
      uploadGoogleDriveFile: 'marketing_upload_google_drive_file',
      importGoogleDriveFilesToMediaLibrary: 'marketing_import_google_drive_files_to_media_library',
    });
  });

  it('is served on the Marketing connector, where Reel Studio is, and nowhere unrelated', () => {
    for (const tool of tools) {
      expect(isListedOn(tool, 'marketing')).toBe(true);
      expect(isListedOn(tool, 'finance')).toBe(false);
      expect(isListedOn(tool, 'app')).toBe(false);
    }
  });

  it.each(tools.map((tool) => [tool.name, tool] as const))('%s says what it does and leaves no argument undescribed', (_name, tool) => {
    expect(tool.description.length).toBeGreaterThan(20);
    expect(undescribed(tool.inputSchema)).toEqual([]);
  });
});

describe('a yes first', () => {
  it.each([
    'shareGoogleDriveFile',
    'removeGoogleDrivePermission',
    'trashGoogleDriveFile',
    'restoreGoogleDriveFile',
    'moveGoogleDriveFile',
    'setGoogleDriveDefaultAccount',
    'disconnectGoogleDriveAccount',
  ])('%s', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
    expect(byField.get(field)?.confirm).toBe(true);
  });

  it('reading, a new folder, a rename, a copy, an upload, an import and a connect link wait for nobody', () => {
    for (const field of [
      'createGoogleDriveFolder',
      'renameGoogleDriveFile',
      'copyGoogleDriveFile',
      'uploadGoogleDriveFile',
      'importGoogleDriveFilesToMediaLibrary',
      'startGoogleDriveConnect',
    ]) {
      expect(needsConfirmation('MUTATION', field)).toBe(false);
      expect(riskOf('MUTATION', field)).toBe('WRITE');
    }
    for (const field of ['googleDriveSearch', 'googleDriveFile', 'googleDrivePermissions', 'googleDriveFolderTree', 'googleDriveDuplicates', 'googleDriveDiagnostics']) {
      expect(riskOf('QUERY', field)).toBe('READ');
    }
    expect(riskOf('MUTATION', 'removeGoogleDrivePermission')).toBe('DESTRUCTIVE');
  });

  it('every change made in Google is marked as acting outside Duncit, and no read is', () => {
    // Inside Duncit only: a consent link changes nothing, a new default is a Duncit setting,
    // and an import writes to Duncit's own Media Library.
    const inside = new Set(['startGoogleDriveConnect', 'setGoogleDriveDefaultAccount', 'importGoogleDriveFilesToMediaLibrary']);
    for (const tool of tools) expect(tool.outward).toBe(tool.kind === 'MUTATION' && !inside.has(tool.field));
  });
});

describe('what an agent is told', () => {
  const toolsIn = (text: string) => [...new Set(text.match(/\bmarketing_[a-z_]+/g) ?? [])];

  it('is told on the gateway and the Marketing connector only', () => {
    expect(instructionsFor(GATEWAY_ENDPOINT)).toContain(GOOGLE_DRIVE_RULE);
    expect(instructionsFor('marketing')).toContain(GOOGLE_DRIVE_RULE);
    expect(instructionsFor('crm')).not.toContain('Google Drive:');
  });

  it('names only tools that exist, the reel steps included', () => {
    const named = toolsIn(GOOGLE_DRIVE_RULE);
    expect(named).toEqual(expect.arrayContaining(['marketing_create_reel_project', 'marketing_add_reel_drive_assets']));
    expect(named.filter((name) => !names.has(name))).toEqual([]);
  });

  it('says which identity Drive is reached as, to follow every page, and that changes wait for a yes', () => {
    expect(GOOGLE_DRIVE_RULE).toContain('source OAUTH means the default connected Google account');
    expect(GOOGLE_DRIVE_RULE).toContain('source SERVICE_ACCOUNT means');
    expect(GOOGLE_DRIVE_RULE).toContain('ALWAYS follow next_page_token until it is empty');
    expect(GOOGLE_DRIVE_RULE).toContain('follow next_cursor until it is empty');
    expect(GOOGLE_DRIVE_RULE).toContain("need the user's yes for each file");
    expect(GOOGLE_DRIVE_RULE).toContain('Never make up a file');
  });

  it('names every Drive tool, so an agent can find each one from the rule', () => {
    const named = new Set(toolsIn(GOOGLE_DRIVE_RULE));
    const unnamed = tools.map((tool) => tool.name).filter((name) => !named.has(name));
    expect(unnamed).toEqual([]);
  });

  it('the make_reel prompt can take its footage from Drive, with tools that exist', () => {
    const prompt = findPrompt('make_reel');
    expect(prompt?.render({})).toContain('Footage from my Google Drive');
    expect(prompt?.tools.filter((name) => !names.has(name))).toEqual([]);
  });
});
