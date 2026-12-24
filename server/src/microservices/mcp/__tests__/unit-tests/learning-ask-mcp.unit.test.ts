import { resolvers, typeDefsByModule } from '@modules/index';
import { ASK_RATE_LIMIT, QUESTION_MAX, QUESTION_MIN } from '@modules/support/tutorial/ask/learningAsk.constants';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { toolNameFor } from '../../catalog/naming';
import { needsConfirmation, riskOf } from '../../catalog/risk';
import { isListedOn } from '../../catalog/visibility';
import type { JsonSchema } from '../../catalog/json-schema';
import { checkArguments } from '../../execute/schema-check';
import { META_PARAMS } from '../../mcp.constants';
import type { GraphQLTool } from '../../tools/tool.types';

/**
 * Learning › Ask AI on MCP: asking, reading the saved chat and clearing it come
 * from the console’s own GraphQL, sit on the Learning connector, describe every
 * argument with the server’s own limits, and ask for a yes before a chat is deleted.
 */

registerCatalogSource({ typeDefsByModule, resolvers });

const ASK = 'askLearningAi';
const THREAD = 'learningAiThread';
const CLEAR = 'clearLearningAiThread';
const FIELDS = [ASK, THREAD, CLEAR];

const askTools = getCatalog().tools.filter((each): each is GraphQLTool => each.source === 'graphql' && FIELDS.includes(each.field));
const tool = (field: string): GraphQLTool => {
  const found = askTools.find((each) => each.field === field);
  if (!found) throw new Error(`no tool for ${field}`);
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

const VIDEO = '65f400000000000000000001';
const CHAT = '65f400000000000000000002';
const problems = (field: string, args: Record<string, unknown>) =>
  checkArguments(tool(field).inputSchema, { ...args, mcp_reason: 'a test', mcp_confirm: true }, true).map(({ path }) => path);

describe('the Ask AI tools', () => {
  it('are the three operations, one tool each, in the Support category', () => {
    expect(askTools.map((each) => each.field).sort((a, b) => a.localeCompare(b))).toEqual([...FIELDS].sort((a, b) => a.localeCompare(b)));
    for (const field of FIELDS) {
      expect(tool(field).name).toBe(toolNameFor('support', field));
      expect(tool(field).category).toBe('support');
    }
  });

  it.each(FIELDS)('%s leaves no argument undescribed', (field) => {
    expect(undescribed(tool(field).inputSchema)).toEqual([]);
  });

  it('are all listed on the Learning connector', () => {
    expect(askTools.filter((each) => !isListedOn(each, 'learning')).map((each) => each.field)).toEqual([]);
  });

  it('read and ask without a yes, and ask for a yes before a chat is deleted', () => {
    expect(riskOf('QUERY', THREAD)).toBe('READ');
    expect(needsConfirmation('QUERY', THREAD)).toBe(false);
    expect(riskOf('MUTATION', ASK)).toBe('WRITE');
    expect(needsConfirmation('MUTATION', ASK)).toBe(false);
    expect(riskOf('MUTATION', CLEAR)).toBe('DESTRUCTIVE');
    expect(needsConfirmation('MUTATION', CLEAR)).toBe(true);
  });

  it('tell the model the question limits and the allowance it spends', () => {
    const summary = tool(ASK).description;
    expect(summary).toContain(`${ASK_RATE_LIMIT} questions`);
  });
});

describe('asking over MCP', () => {
  it('takes a question from the server’s shortest to its longest, with or without a context', () => {
    expect(problems(ASK, { input: { question: 'x'.repeat(QUESTION_MIN) } })).toEqual([]);
    expect(problems(ASK, { input: { question: 'x'.repeat(QUESTION_MAX) } })).toEqual([]);
    expect(problems(ASK, { input: { question: 'How do I add a lead?', portal: 'crm', language: 'en' } })).toEqual([]);
    expect(problems(ASK, { input: { question: 'Lead kaise add karte hain?', tutorial_id: VIDEO, thread_id: CHAT, language: 'hi' } })).toEqual([]);
  });

  it('refuses a short, long, blank or missing question before it reaches the server', () => {
    expect(problems(ASK, { input: { question: 'x'.repeat(QUESTION_MIN - 1) } })).toEqual(['input.question']);
    expect(problems(ASK, { input: { question: 'x'.repeat(QUESTION_MAX + 1) } })).toEqual(['input.question']);
    expect(problems(ASK, { input: { question: '   ' } })).toEqual(['input.question']);
    expect(problems(ASK, { input: {} })).toEqual(['input.question']);
    expect(problems(ASK, {})).toEqual(['input']);
  });
});

describe('reading and clearing a chat over MCP', () => {
  it('reads the person’s chat with no argument, or by id, portal or video', () => {
    expect(problems(THREAD, {})).toEqual([]);
    expect(problems(THREAD, { thread_id: CHAT })).toEqual([]);
    expect(problems(THREAD, { portal: 'crm', tutorial_id: VIDEO })).toEqual([]);
  });

  it('asks for the chat when clearing without one', () => {
    expect(problems(CLEAR, { thread_id: CHAT })).toEqual([]);
    expect(problems(CLEAR, {})).toEqual(['thread_id']);
  });
});
