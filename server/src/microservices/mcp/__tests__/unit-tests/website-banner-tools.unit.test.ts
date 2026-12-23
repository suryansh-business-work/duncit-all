/**
 * Website portal › Banners as tools of the REAL catalog: the family is whole and
 * on the Website connector, every argument is described with the server's own
 * limits, and what changes the public websites waits for the person's yes.
 */
import { resolvers, typeDefsByModule } from '@modules/index';
import { BANNER_LIMITS } from '@modules/crm/marketing/websiteExperience/banners/wxBanner.types';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import type { JsonSchema } from '../../catalog/json-schema';
import { needsConfirmation, reachesOutside, riskOf } from '../../catalog/risk';
import { isListedOn } from '../../catalog/visibility';
import { checkArguments } from '../../execute/schema-check';
import { META_PARAMS } from '../../mcp.constants';
import type { GraphQLTool } from '../../tools/tool.types';

registerCatalogSource({ typeDefsByModule, resolvers });
const tools = getCatalog().tools.filter((tool): tool is GraphQLTool => tool.source === 'graphql' && tool.module === 'websiteBannerTypeDefs');
const named = (name: string): GraphQLTool => {
  const found = tools.find((tool) => tool.name === name);
  if (!found) throw new Error(`no tool ${name}`);
  return found;
};

function undescribed(schema: JsonSchema, path = ''): string[] {
  return Object.entries(schema.properties ?? {}).flatMap(([name, property]) => {
    if ((META_PARAMS as readonly string[]).includes(name)) return [];
    const here = `${path}${name}`;
    const inner = [...undescribed(property, `${here}.`), ...(property.items ? undescribed(property.items, `${here}[].`) : [])];
    return property.description ? inner : [here, ...inner];
  });
}

const strip = { kind: 'STRIP', name: 'Launch offer', sites: ['PARTNERS'], text: 'First 3 months free, 0% commission' };
const problems = (input: Record<string, unknown>) => checkArguments(named('website_create_website_banner').inputSchema, { input: { ...strip, ...input } }, 'MUTATION').map((issue) => issue.path);

describe('the banner tools', () => {
  it('are the whole family and nothing else, on the Website connector only', () => {
    expect(tools.map((tool) => tool.name).sort((a, b) => a.localeCompare(b))).toEqual([
      'website_create_website_banner',
      'website_delete_website_banner',
      'website_set_website_banner_enabled',
      'website_set_website_banner_priority',
      'website_update_website_banner',
      'website_website_banner_sites',
      'website_website_banners',
    ]);
    for (const tool of tools) expect(isListedOn(tool, 'website-app')).toBe(true);
    expect(isListedOn(named('website_create_website_banner'), 'finance')).toBe(false);
  });

  it.each(tools.map((tool) => [tool.name, tool] as const))('%s leaves no argument undescribed', (_name, tool) => {
    expect(undescribed(tool.inputSchema)).toEqual([]);
  });

  it('asks for a yes before a banner can go live or change on the websites, and reads freely', () => {
    for (const field of ['createWebsiteBanner', 'updateWebsiteBanner', 'setWebsiteBannerEnabled', 'deleteWebsiteBanner']) expect(needsConfirmation('MUTATION', field)).toBe(true);
    for (const field of ['createWebsiteBanner', 'updateWebsiteBanner', 'setWebsiteBannerEnabled', 'setWebsiteBannerPriority']) expect(reachesOutside('MUTATION', field)).toBe(true);
    expect(needsConfirmation('MUTATION', 'setWebsiteBannerPriority')).toBe(false);
    expect(riskOf('MUTATION', 'deleteWebsiteBanner')).toBe('DESTRUCTIVE');
    expect(riskOf('QUERY', 'websiteBanners')).toBe('READ');
    expect(needsConfirmation('QUERY', 'websiteBanners')).toBe(false);
  });

  it('refuses what the Website portal’s form refuses before anything runs', () => {
    expect(problems({})).toEqual([]);
    expect(problems({ text: 'x'.repeat(BANNER_LIMITS.text + 1) })).toEqual(['input.text']);
    expect(problems({ priority: BANNER_LIMITS.priority + 1 })).toEqual(['input.priority']);
    expect(problems({ theme: 'NEON' })).toEqual(['input.theme']);
    expect(problems({ kind: 'POPUP' })).toEqual(['input.kind']);
    const days = (value: number) => checkArguments(named('website_website_banners').inputSchema, { kind: 'STRIP', days: value }, 'QUERY').map((issue) => issue.path);
    expect(days(30)).toEqual([]);
    expect(days(6)).toEqual(['days']);
    expect(days(401)).toEqual(['days']);
  });
});
