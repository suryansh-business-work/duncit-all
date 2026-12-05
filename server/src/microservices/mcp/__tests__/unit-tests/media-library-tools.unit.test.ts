/**
 * The Media Library tools against the REAL catalog: files, folders, Drive
 * folders and moving files are Marketing tools; removing a file or a folder
 * waits for a yes; every argument is described; and the rule an agent is told
 * — and the make_reel prompt — name only tools that exist.
 */
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import type { JsonSchema } from '../../catalog/json-schema';
import { needsConfirmation, riskOf } from '../../catalog/risk';
import { isListedOn } from '../../catalog/visibility';
import { GATEWAY_ENDPOINT, META_PARAMS } from '../../mcp.constants';
import { MEDIA_LIBRARY_RULE } from '../../server/media-library-rules';
import { instructionsFor } from '../../server/mcp.server';
import { findPrompt } from '../../server/prompts';
import type { GraphQLTool } from '../../tools/tool.types';

registerCatalogSource({ typeDefsByModule, resolvers });
const catalog = getCatalog().tools;
const tools = catalog.flatMap((tool): GraphQLTool[] => (tool.source === 'graphql' && tool.module === 'mediaAssetTypeDefs' ? [tool] : []));
const byField = new Map(tools.map((tool) => [tool.field, tool]));
const names = new Set(catalog.map((tool) => tool.name));

const undescribed = (schema: JsonSchema, path = ''): string[] =>
  Object.entries(schema.properties ?? {}).flatMap(([name, property]) => {
    if ((META_PARAMS as readonly string[]).includes(name)) return [];
    const here = `${path}${name}`;
    const inner = undescribed(property, `${here}.`);
    return property.description ? inner : [here, ...inner];
  });

describe('every Media Library operation', () => {
  it('is a Marketing tool with a name an agent can guess', () => {
    expect(Object.fromEntries(tools.map((tool) => [tool.field, tool.name]))).toEqual({
      mediaAssetsTable: 'marketing_media_assets_table',
      mediaAsset: 'marketing_media_asset',
      mediaLibraryBrowse: 'marketing_media_library_browse',
      mediaFolder: 'marketing_media_folder',
      mediaLibraryDriveFolder: 'marketing_media_library_drive_folder',
      mediaLibraryDriveStatus: 'marketing_media_library_drive_status',
      addMediaAsset: 'marketing_add_media_asset',
      updateMediaAsset: 'marketing_update_media_asset',
      moveMediaAssets: 'marketing_move_media_assets',
      deleteMediaAsset: 'marketing_delete_media_asset',
      createMediaFolder: 'marketing_create_media_folder',
      updateMediaFolder: 'marketing_update_media_folder',
      deleteMediaFolder: 'marketing_delete_media_folder',
    });
  });

  it('is served on the Marketing connector and nowhere unrelated', () => {
    for (const tool of tools) {
      expect(isListedOn(tool, 'marketing')).toBe(true);
      expect(isListedOn(tool, 'finance')).toBe(false);
    }
  });

  it.each(tools.map((tool) => [tool.name, tool] as const))('%s says what it does and leaves no argument undescribed', (_name, tool) => {
    expect(tool.description.length).toBeGreaterThan(20);
    expect(undescribed(tool.inputSchema)).toEqual([]);
  });
});

describe('a yes first', () => {
  it.each(['deleteMediaAsset', 'deleteMediaFolder'])('%s', (field) => {
    expect(needsConfirmation('MUTATION', field)).toBe(true);
    expect(byField.get(field)?.confirm).toBe(true);
  });

  it('adding, changing and moving wait for nobody, and reading is a read', () => {
    for (const field of ['addMediaAsset', 'updateMediaAsset', 'moveMediaAssets', 'createMediaFolder', 'updateMediaFolder']) {
      expect(riskOf('MUTATION', field)).toBe('WRITE');
      expect(needsConfirmation('MUTATION', field)).toBe(false);
    }
    for (const field of ['mediaLibraryBrowse', 'mediaLibraryDriveFolder', 'mediaLibraryDriveStatus']) expect(riskOf('QUERY', field)).toBe('READ');
  });

  it('nothing here changes anything outside Duncit — a Drive folder is only read', () => {
    for (const tool of tools) expect(tool.outward).toBe(false);
  });
});

describe('what an agent is told', () => {
  const toolsIn = (text: string) => [...new Set(text.match(/\bmarketing_[a-z_]+/g) ?? [])];

  it('is told on the gateway and the Marketing connector only', () => {
    expect(instructionsFor(GATEWAY_ENDPOINT)).toContain(MEDIA_LIBRARY_RULE);
    expect(instructionsFor('marketing')).toContain(MEDIA_LIBRARY_RULE);
    expect(instructionsFor('crm')).not.toContain('Media Library: it holds');
  });

  it('names only tools that exist, the reel steps included', () => {
    const named = toolsIn(MEDIA_LIBRARY_RULE);
    expect(named).toEqual(expect.arrayContaining(['marketing_create_media_folder', 'marketing_add_reel_upload_assets', 'marketing_add_reel_drive_assets']));
    expect(named.filter((name) => !names.has(name))).toEqual([]);
  });

  it('says removing a folder waits for a yes and that nothing is made up', () => {
    expect(MEDIA_LIBRARY_RULE).toContain("needs the user's yes");
    expect(MEDIA_LIBRARY_RULE).toContain('Never make up a file');
  });

  it('the make_reel prompt can take files from the Media Library, with tools that exist', () => {
    const prompt = findPrompt('make_reel');
    expect(prompt?.render({})).toContain('Files from the Marketing Media Library');
    expect(prompt?.tools).toEqual(expect.arrayContaining(['marketing_media_library_browse', 'marketing_add_reel_upload_assets']));
    expect(prompt?.tools.filter((name) => !names.has(name))).toEqual([]);
  });
});
