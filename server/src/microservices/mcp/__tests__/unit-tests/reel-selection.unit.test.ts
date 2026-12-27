import { print, validate } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import type { GraphQLTool } from '../../tools/tool.types';

/**
 * The reel tools read a reel as deep as its words: `spec.scenes[].texts` and
 * `.overlays` sit one level below what the catalog follows by default, and an
 * agent that saves a spec back without them would erase them.
 */
registerCatalogSource({ typeDefsByModule, resolvers });
const catalog = getCatalog();

const toolFor = (field: string): GraphQLTool => {
  const found = catalog.tools.find((tool): tool is GraphQLTool => tool.source === 'graphql' && tool.field === field);
  if (!found) throw new Error(`no tool for ${field}`);
  return found;
};

describe('the MCP reel tools', () => {
  it.each(['reelProject', 'saveReelSpec', 'createReelProject', 'updateReelProject', 'addReelStockAssets'])('%s returns every scene’s texts and overlays', (field) => {
    const tool = toolFor(field);
    const text = print(tool.document).replace(/\s+/g, ' ');
    expect(text).toContain('texts { id text position style animation start_ms duration_ms color background }');
    expect(text).toContain('overlays { id asset_id corner width_pct opacity start_ms duration_ms }');
    expect(validate(catalog.schema, tool.document)).toEqual([]);
  });
});
