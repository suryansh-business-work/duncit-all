/**
 * Finding the right tool, over the REAL catalog and a plain member's real
 * capabilities. Each question here is one people asked the assistant and it
 * answered "I couldn't find a tool for that", or one written the way members
 * write (Hinglish, Hindi, everyday English).
 */
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '@microservices/mcp/catalog/catalog';
import type { McpTool } from '@microservices/mcp/tools/tool.types';
import { compactParameters, toolSheet } from '../../mcp/askDuncit.toolSheet';
import { rankTools, searchTerms } from '../../mcp/askDuncit.search';
import { isEngineExcluded, policyAllows } from '../../rbac/askDuncit.capabilities';
import { defaultRolePolicy } from '../../settings/askDuncitSettings.defaults';

registerCatalogSource({ typeDefsByModule, resolvers });
const member = defaultRolePolicy('MEMBER');
const memberTools = getCatalog().tools.filter((tool) => !isEngineExcluded(tool) && policyAllows(tool, member, true));
const names = (question: string, limit = 5) => rankTools(memberTools, question, limit).map(({ tool }) => tool.name);

describe('what a member’s assistant can reach', () => {
  it('is what their app does — hundreds of operations, not the consoles’ thousands', () => {
    expect(memberTools.length).toBeGreaterThan(150);
    expect(memberTools.length).toBeLessThan(600);
  });

  it('never holds a console’s table or another person’s record', () => {
    expect(memberTools.map((tool) => tool.name)).not.toEqual(expect.arrayContaining(['pods_pods_table', 'users_users_table']));
  });
});

describe('rankTools', () => {
  it.each([
    ['Update my profile', 'account_update_my_profile'],
    ['Check my account health', 'users_my_account_health'],
    ['Check My Notifications', 'account_my_notifications'],
    ['mera wallet balance kitna hai', 'finance_my_wallet'],
    ['mere notifications dikhao', 'account_my_notifications'],
    ['show my saved pods', 'account_my_saved_pods'],
    ['my coins', 'loyalty_my_coin_balance'],
  ])('puts the tool for “%s” among the first', (question, expected) => {
    expect(names(question)).toContain(expected);
  });

  it('answers a tool asked for by its own name', () => {
    expect(names('finance_my_wallet', 1)).toEqual(['finance_my_wallet']);
  });

  it('finds nothing in words that name nothing', () => {
    expect(names('hai ka ki')).toEqual([]);
    expect(names('')).toEqual([]);
  });

  it('puts a read before a change unless a change was asked for', () => {
    const read = { source: 'graphql', kind: 'QUERY', risk: 'READ', field: 'x', name: 'pods_widget', title: 'Widget', description: '', category: 'pods' } as unknown as McpTool;
    const write = { ...read, kind: 'MUTATION', risk: 'WRITE', name: 'pods_set_widget' } as McpTool;
    expect(rankTools([write, read], 'widget', 2).map(({ tool }) => tool.name)).toEqual(['pods_widget', 'pods_set_widget']);
    expect(rankTools([write, read], 'set widget', 2)[0].tool.name).toBe('pods_set_widget');
  });

  it('lets a rare word outweigh one many tools share', () => {
    const make = (name: string) => ({ source: 'graphql', kind: 'QUERY', risk: 'READ', field: 'x', name, title: '', description: '', category: 'pods' }) as unknown as McpTool;
    const tools = [...Array.from({ length: 30 }, (_, i) => make(`pods_thing_${i}x`)), make('clubs_badminton')];
    expect(rankTools(tools, 'pods badminton', 1)[0].tool.name).toBe('clubs_badminton');
  });
});

describe('searchTerms', () => {
  it('turns Hinglish, Hindi and everyday words into Duncit’s own', () => {
    expect(searchTerms('mere paise wapas')).toEqual(expect.arrayContaining(['my', 'wallet', 'refund']));
    expect(searchTerms('मेरा टिकट दिखाओ')).toEqual(expect.arrayContaining(['my', 'ticket']));
    expect(searchTerms('upcoming events around here')).toEqual(expect.arrayContaining(['pod', 'nearby']));
  });

  it('drops the words every question has', () => {
    expect(searchTerms('can you please show me the')).toEqual([]);
  });
});

describe('a tool in one line', () => {
  const profile = getCatalog().byName.get('account_update_my_profile') as McpTool;

  it('names the parameters the model has to fill, one level into an input', () => {
    const sheet = compactParameters(profile);
    expect(sheet).toContain('input.first_name');
    expect(sheet).not.toContain('mcp_reason');
  });

  it('says what it does and that it waits for approval, without how it runs', () => {
    const line = toolSheet(profile, true);
    expect(line).toMatch(/^- account_update_my_profile \(changes data, needs their approval\): /);
    expect(line).not.toContain('Runs the Duncit GraphQL');
    expect(toolSheet(getCatalog().byName.get('finance_my_wallet') as McpTool, false)).toContain('(reads)');
  });

  it('says so when a tool takes nothing', () => {
    expect(compactParameters({ inputSchema: { type: 'object', properties: {} } } as unknown as McpTool)).toBe('no parameters');
  });

  it('points at describe_tool when there are too many parameters to show', () => {
    const properties = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`p${i}`, { type: 'string' }]));
    expect(compactParameters({ inputSchema: { type: 'object', properties } } as unknown as McpTool)).toContain('describe_tool shows all 30');
  });
});
