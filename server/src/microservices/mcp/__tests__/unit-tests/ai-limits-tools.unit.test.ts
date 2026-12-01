/**
 * AI usage limits over MCP: every operation the AI portal has is a tool with
 * its arguments explained, a change of who may spend waits for a yes, a member
 * reads only their own usage, and no agent can ask for more on a member's
 * connector or raise anything a person could not.
 */
import { Kind, visit } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { APP_PERSON_ONLY } from '../../catalog/connector-shared';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { AI_LIMITS_RULE, MY_AI_USAGE_RULE } from '../../server/ai-limits';
import { instructionsFor } from '../../server/mcp.server';
import { findPrompt } from '../../server/prompts';
import type { GraphQLTool } from '../../tools/tool.types';

registerCatalogSource({ typeDefsByModule, resolvers });
const tools = new Map(getCatalog().tools.flatMap((tool) => (tool.source === 'graphql' ? [[tool.name, tool] as const] : [])));

function tool(name: string): GraphQLTool {
  const found = tools.get(name);
  if (!found) throw new Error(`no tool ${name}`);
  return found;
}

const READS = [
  'ai_ai_limits_overview',
  'ai_ai_limit_settings',
  'ai_ai_limit_places',
  'ai_ai_limit_people_table',
  'ai_ai_limit_allowance',
  'ai_ai_limit_find_people',
  'ai_ai_usage_report',
  'ai_ai_subscription_report',
  'ai_ai_limit_requests_table',
  'ai_my_ai_usage',
];
const WRITES = [
  'ai_update_ai_limit_settings',
  'ai_set_ai_limit',
  'ai_add_ai_limit_extra',
  'ai_set_ai_limit_blocked',
  'ai_reset_ai_limit',
  'ai_decide_ai_limit_request',
  'ai_request_more_ai_usage',
];

it.each(READS)('%s only reads', (name) => {
  expect(tool(name)).toMatchObject({ kind: 'QUERY', risk: 'READ', confirm: false, category: 'ai' });
});

it.each(WRITES)('%s changes who may spend, so it waits for a yes and a reason', (name) => {
  expect(tool(name)).toMatchObject({ kind: 'MUTATION', confirm: true, category: 'ai' });
  expect(tool(name).inputSchema.required).toEqual(expect.arrayContaining(['mcp_reason', 'mcp_confirm']));
});

it.each([...READS, ...WRITES])('%s explains itself and every argument it takes', (name) => {
  expect(tool(name).description.length).toBeGreaterThan(60);
  const undescribed = Object.entries(tool(name).inputSchema.properties ?? {}).filter(([key, schema]) => key !== 'input' && !schema.description);
  expect(undescribed).toEqual([]);
});

it('reads back the token figures, which the credential filter must not mistake for secrets', () => {
  const fields = new Set<string>();
  visit(tool('ai_ai_limit_people_table').document, { [Kind.FIELD]: { enter: (node) => void fields.add(node.name.value) } });
  expect([...fields]).toEqual(expect.arrayContaining(['limit_usd', 'limit_tokens', 'used_usd', 'used_tokens', 'percent', 'state']));
  const settings = new Set<string>();
  visit(tool('ai_ai_limit_settings').document, { [Kind.FIELD]: { enter: (node) => void settings.add(node.name.value) } });
  expect(settings.has('default_user_limit_tokens')).toBe(true);
});

it('holds amounts and texts to the bounds the forms enforce', () => {
  const input = (name: string) => tool(name).inputSchema.properties?.input?.properties ?? {};
  expect(input('ai_set_ai_limit').limit_usd).toMatchObject({ minimum: 0, maximum: 100_000 });
  expect(input('ai_request_more_ai_usage').reason).toMatchObject({ minLength: 10, maxLength: 500 });
  expect(tool('ai_add_ai_limit_extra').inputSchema.properties?.amount_usd).toMatchObject({ minimum: 0.01 });
});

it('offers a member their own usage only, and leaves asking for more to the person', () => {
  expect(tool('ai_my_ai_usage').alsoIn).toContain('account');
  for (const name of [...READS.filter((read) => read !== 'ai_my_ai_usage'), ...WRITES]) expect(tool(name).alsoIn ?? []).not.toContain('account');
  expect(APP_PERSON_ONLY.has('MUTATION:requestMoreAiUsage')).toBe(true);
});

it('tells the AI connector and the gateway how limits work, and a member connector how to read theirs', () => {
  expect(instructionsFor('ai')).toContain(AI_LIMITS_RULE);
  expect(instructionsFor(GATEWAY_ENDPOINT)).toContain(AI_LIMITS_RULE);
  expect(instructionsFor('app')).toContain(MY_AI_USAGE_RULE);
  expect(instructionsFor('crm')).not.toContain(AI_LIMITS_RULE);
});

it('reviews usage without changing anything until the person says yes', () => {
  const prompt = findPrompt('review_ai_usage');
  expect(prompt?.render({ days: '7' })).toContain('over the last 7 days');
  expect(prompt?.render({})).toContain('Change nothing yet.');
});
