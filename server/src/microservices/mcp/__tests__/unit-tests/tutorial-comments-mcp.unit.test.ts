import { resolvers, typeDefsByModule } from '@modules/index';
import { COMMENT_MAX_PAGE_SIZE } from '@modules/support/tutorial/tutorialComment.rules';
import { TUTORIAL_COMMENT_MAX, TUTORIAL_COMMENT_REASON_MAX } from '@modules/support/tutorial/tutorial.validator';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { toolNameFor } from '../../catalog/naming';
import { needsConfirmation, riskOf } from '../../catalog/risk';
import { isListedOn } from '../../catalog/visibility';
import type { JsonSchema } from '../../catalog/json-schema';
import { checkArguments } from '../../execute/schema-check';
import { META_PARAMS } from '../../mcp.constants';
import type { GraphQLTool } from '../../tools/tool.types';

/**
 * Learning › a video’s comments on MCP: the thread, replies, likes, shares,
 * edits and the moderators’ remove come from the console’s own GraphQL, sit on
 * the Learning connector, describe every argument with the server’s own
 * limits, and ask for a yes before anything is taken down.
 */

registerCatalogSource({ typeDefsByModule, resolvers });

const READS = ['tutorialComments'];
const WRITES = ['addTutorialComment', 'editTutorialComment', 'toggleTutorialCommentLike', 'recordTutorialCommentShare'];
const TAKE_DOWNS = ['deleteMyTutorialComment', 'removeTutorialComment'];
const FIELDS = [...READS, ...WRITES, ...TAKE_DOWNS];

const commentTools = getCatalog().tools.filter(
  (each): each is GraphQLTool => each.source === 'graphql' && FIELDS.includes(each.field)
);
const tool = (field: string): GraphQLTool => {
  const found = commentTools.find((each) => each.field === field);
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
const COMMENT = '65f400000000000000000002';
const problems = (field: string, args: Record<string, unknown>) =>
  checkArguments(tool(field).inputSchema, { ...args, mcp_reason: 'a test', mcp_confirm: true }, true).map(({ path }) => path);

describe('the comment tools', () => {
  it('are every comment operation, one tool each, in the Support category', () => {
    expect(commentTools.map((each) => each.field).sort((a, b) => a.localeCompare(b))).toEqual([...FIELDS].sort((a, b) => a.localeCompare(b)));
    for (const field of FIELDS) {
      expect(tool(field).name).toBe(toolNameFor('support', field));
      expect(tool(field).category).toBe('support');
    }
  });

  it.each(FIELDS)('%s leaves no argument undescribed', (field) => {
    expect(undescribed(tool(field).inputSchema)).toEqual([]);
  });

  it('are all listed on the Learning connector', () => {
    expect(commentTools.filter((each) => !isListedOn(each, 'learning')).map((each) => each.field)).toEqual([]);
  });

  it('read and write without a yes, and ask for a yes before any comment is taken down', () => {
    for (const field of READS) {
      expect(riskOf('QUERY', field)).toBe('READ');
      expect(needsConfirmation('QUERY', field)).toBe(false);
    }
    for (const field of WRITES) {
      expect(riskOf('MUTATION', field)).toBe('WRITE');
      expect(needsConfirmation('MUTATION', field)).toBe(false);
    }
    for (const field of TAKE_DOWNS) {
      expect(riskOf('MUTATION', field)).toBe('DESTRUCTIVE');
      expect(needsConfirmation('MUTATION', field)).toBe(true);
    }
  });
});

describe('writing a comment over MCP', () => {
  it('takes a comment from one character up to the server’s longest, with or without a parent', () => {
    expect(problems('addTutorialComment', { tutorial_id: VIDEO, text: 'x' })).toEqual([]);
    expect(problems('addTutorialComment', { tutorial_id: VIDEO, text: 'x'.repeat(TUTORIAL_COMMENT_MAX), parent_id: COMMENT })).toEqual([]);
    expect(problems('editTutorialComment', { comment_id: COMMENT, text: 'x'.repeat(TUTORIAL_COMMENT_MAX) })).toEqual([]);
  });

  it('refuses a blank, missing or too-long comment before it reaches the server', () => {
    expect(problems('addTutorialComment', { tutorial_id: VIDEO, text: '' })).toEqual(['text']);
    expect(problems('addTutorialComment', { tutorial_id: VIDEO, text: '   ' })).toEqual(['text']);
    expect(problems('addTutorialComment', { tutorial_id: VIDEO })).toEqual(['text']);
    expect(problems('addTutorialComment', { tutorial_id: VIDEO, text: 'x'.repeat(TUTORIAL_COMMENT_MAX + 1) })).toEqual(['text']);
    expect(problems('editTutorialComment', { comment_id: COMMENT, text: 'x'.repeat(TUTORIAL_COMMENT_MAX + 1) })).toEqual(['text']);
  });

  it('asks for the video, or the comment, when it is missing', () => {
    expect(problems('addTutorialComment', { text: 'Hi' })).toEqual(['tutorial_id']);
    for (const field of ['editTutorialComment', 'toggleTutorialCommentLike', 'recordTutorialCommentShare', 'deleteMyTutorialComment', 'removeTutorialComment']) {
      expect(problems(field, { text: 'Hi' })).toContain('comment_id');
    }
  });
});

describe('reading and moderating over MCP', () => {
  it('holds a page to the server’s page size and the sort to its three orders', () => {
    expect(problems('tutorialComments', { tutorial_id: VIDEO, sort: 'TOP', page: 1, page_size: COMMENT_MAX_PAGE_SIZE })).toEqual([]);
    expect(problems('tutorialComments', { tutorial_id: VIDEO, page_size: COMMENT_MAX_PAGE_SIZE + 1 })).toEqual(['page_size']);
    expect(problems('tutorialComments', { tutorial_id: VIDEO, page_size: 0 })).toEqual(['page_size']);
    expect(problems('tutorialComments', { tutorial_id: VIDEO, page: 0 })).toEqual(['page']);
    expect(problems('tutorialComments', { tutorial_id: VIDEO, sort: 'LOUDEST' })).toEqual(['sort']);
  });

  it('keeps a removal reason to the server’s length, and lets it be left out', () => {
    expect(problems('removeTutorialComment', { comment_id: COMMENT })).toEqual([]);
    expect(problems('removeTutorialComment', { comment_id: COMMENT, reason: 'r'.repeat(TUTORIAL_COMMENT_REASON_MAX) })).toEqual([]);
    expect(problems('removeTutorialComment', { comment_id: COMMENT, reason: 'r'.repeat(TUTORIAL_COMMENT_REASON_MAX + 1) })).toEqual(['reason']);
  });
});
