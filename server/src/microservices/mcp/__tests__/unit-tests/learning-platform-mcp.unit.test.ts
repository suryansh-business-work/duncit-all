import { resolvers, typeDefsByModule } from '@modules/index';
import {
  COLLEAGUE_MAX_PAGE_SIZE,
  DASHBOARD_DAYS_MAX,
  DASHBOARD_DAYS_MIN,
  TEAM_MAX_PAGE_SIZE,
} from '@modules/support/tutorial/learning.constants';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { deniedReason } from '../../catalog/denylist';
import { toolNameFor } from '../../catalog/naming';
import { needsConfirmation, riskOf } from '../../catalog/risk';
import { isListedOn } from '../../catalog/visibility';
import type { JsonSchema } from '../../catalog/json-schema';
import { checkArguments } from '../../execute/schema-check';
import { META_PARAMS } from '../../mcp.constants';
import type { GraphQLTool } from '../../tools/tool.types';

/**
 * Learning › the platform on MCP: a person's dashboard, the managers' reports,
 * the colleagues comparison and the library with its bulk actions come from the
 * console's own GraphQL, sit on the Learning connector, describe every argument
 * with the server's own limits, and ask for a yes before a status changes. The
 * player's heartbeat is never a tool: an agent watches nothing.
 */

registerCatalogSource({ typeDefsByModule, resolvers });

const READS = ['myLearningDashboard', 'learningUserReport', 'learningTeamOverview', 'learningColleagues', 'learningVideosTable'];
const WRITES = ['setLearningCompleted', 'setLearningVideosStatus', 'reorderLearningPlaylist'];
const FIELDS = [...READS, ...WRITES];
const LIBRARY_WRITES = ['createTutorial', 'updateTutorial', 'deleteTutorial'];

const catalog = getCatalog();
const tools = catalog.tools.filter((each): each is GraphQLTool => each.source === 'graphql' && [...FIELDS, ...LIBRARY_WRITES].includes(each.field));
const tool = (field: string): GraphQLTool => {
  const found = tools.find((each) => each.field === field);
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
const PERSON = '65f400000000000000000002';
const problems = (field: string, args: Record<string, unknown>) =>
  checkArguments(tool(field).inputSchema, { ...args, mcp_reason: 'a test', mcp_confirm: true }, true)
    .map(({ path }) => path)
    .sort((a, b) => a.localeCompare(b));

describe('the Learning platform tools', () => {
  it('are one tool for each operation, in the Support category', () => {
    expect(tools.filter((each) => FIELDS.includes(each.field)).map((each) => each.field).sort((a, b) => a.localeCompare(b))).toEqual(
      [...FIELDS].sort((a, b) => a.localeCompare(b))
    );
    for (const field of FIELDS) {
      expect(tool(field).name).toBe(toolNameFor('support', field));
      expect(tool(field).category).toBe('support');
    }
  });

  it.each(FIELDS)('%s leaves no argument undescribed', (field) => {
    expect(undescribed(tool(field).inputSchema)).toEqual([]);
  });

  it('are listed on the Learning connector, with the three writes of the upload screen, and every one on the Support connector', () => {
    // A manual tick is on the Support connector until a Learning screen sends it (portal-parity lends only what a screen sends).
    expect(tools.filter((each) => each.field !== 'setLearningCompleted' && !isListedOn(each, 'learning')).map((each) => each.field)).toEqual([]);
    expect(isListedOn(tool('setLearningCompleted'), 'learning')).toBe(false);
    expect(tools.filter((each) => !isListedOn(each, 'support')).map((each) => each.field)).toEqual([]);
  });

  it('keep the player’s heartbeat away from an agent, which watches nothing', () => {
    expect(catalog.tools.some((each) => each.source === 'graphql' && each.field === 'reportLearningHeartbeat')).toBe(false);
    const skipped = catalog.skipped.find((each) => each.field === 'reportLearningHeartbeat');
    expect(skipped?.kind).toBe('MUTATION');
    expect(skipped?.reason).toBe(deniedReason('reportLearningHeartbeat'));
    expect(deniedReason('reportLearningHeartbeat')).toContain('an agent watches nothing');
  });
});

describe('what the Learning platform tools do to data', () => {
  it.each(READS)('%s only reads, so it asks for no yes', (field) => {
    expect(riskOf('QUERY', field)).toBe('READ');
    expect(needsConfirmation('QUERY', field)).toBe(false);
  });

  it('asks for a yes before a tick or a status changes, since both change what staff are judged on', () => {
    for (const field of ['setLearningCompleted', 'setLearningVideosStatus']) {
      expect(riskOf('MUTATION', field)).toBe('WRITE');
      expect(needsConfirmation('MUTATION', field)).toBe(true);
    }
  });

  it('puts a playlist in order without a yes, and asks for one before a video is deleted', () => {
    expect(riskOf('MUTATION', 'reorderLearningPlaylist')).toBe('WRITE');
    expect(needsConfirmation('MUTATION', 'reorderLearningPlaylist')).toBe(false);
    expect(riskOf('MUTATION', 'deleteTutorial')).toBe('DESTRUCTIVE');
    expect(needsConfirmation('MUTATION', 'deleteTutorial')).toBe(true);
  });

  it('ask for a reason on every write, so the activity log says why', () => {
    for (const field of [...WRITES, ...LIBRARY_WRITES]) {
      expect(tool(field).inputSchema.required).toContain('mcp_reason');
    }
  });
});

describe('the dashboard and the colleagues over MCP', () => {
  it('takes a day count from the server’s shortest to its longest, or none', () => {
    expect(problems('myLearningDashboard', {})).toEqual([]);
    expect(problems('myLearningDashboard', { days: DASHBOARD_DAYS_MIN })).toEqual([]);
    expect(problems('myLearningDashboard', { days: DASHBOARD_DAYS_MAX })).toEqual([]);
    expect(problems('myLearningDashboard', { days: DASHBOARD_DAYS_MIN - 1 })).toEqual(['days']);
    expect(problems('myLearningDashboard', { days: DASHBOARD_DAYS_MAX + 1 })).toEqual(['days']);
  });

  it('pages the colleagues up to the server’s cap and refuses a page or a size outside it', () => {
    expect(problems('learningColleagues', {})).toEqual([]);
    expect(problems('learningColleagues', { portal: 'crm', days: 30, search: 'asha', page: 2, page_size: COLLEAGUE_MAX_PAGE_SIZE })).toEqual([]);
    expect(problems('learningColleagues', { page_size: COLLEAGUE_MAX_PAGE_SIZE + 1 })).toEqual(['page_size']);
    expect(problems('learningColleagues', { page_size: 0 })).toEqual(['page_size']);
    expect(problems('learningColleagues', { page: 0 })).toEqual(['page']);
    expect(problems('learningColleagues', { days: DASHBOARD_DAYS_MAX + 1 })).toEqual(['days']);
  });
});

describe('the managers’ reports over MCP', () => {
  it('asks for the person and both days of a report, and fills in nothing itself', () => {
    expect(problems('learningUserReport', { user_id: PERSON, from: '2026-12-19', to: '2026-12-19' })).toEqual([]);
    expect(problems('learningUserReport', {})).toEqual(['from', 'to', 'user_id']);
    expect(problems('learningUserReport', { user_id: PERSON, from: '2026-12-19' })).toEqual(['to']);
  });

  it('asks for both days of the team overview and pages it up to the server’s cap', () => {
    expect(problems('learningTeamOverview', { from: '2026-12-01', to: '2026-12-20', page_size: TEAM_MAX_PAGE_SIZE })).toEqual([]);
    expect(problems('learningTeamOverview', {})).toEqual(['from', 'to']);
    expect(problems('learningTeamOverview', { from: '2026-12-01', to: '2026-12-20', page_size: TEAM_MAX_PAGE_SIZE + 1 })).toEqual(['page_size']);
    expect(problems('learningTeamOverview', { from: '2026-12-01', to: '2026-12-20', page: 0 })).toEqual(['page']);
  });

  it('tells the model to answer from figures and never to accuse', () => {
    expect(tool('learningUserReport').description).toContain('never call it a score or accuse anyone');
    expect(tool('learningColleagues').description).toContain('never shows skip, speed or integrity figures');
  });
});

describe('the library and its bulk actions over MCP', () => {
  it('asks for the videos and the status to set, and refuses a status that does not exist', () => {
    expect(problems('setLearningVideosStatus', { ids: [VIDEO], status: 'PUBLISHED' })).toEqual([]);
    expect(problems('setLearningVideosStatus', { ids: [VIDEO], status: 'ARCHIVED' })).toEqual(['status']);
    expect(problems('setLearningVideosStatus', {})).toEqual(['ids', 'status']);
  });

  it('asks for the portal, the playlist and the order of a reorder', () => {
    expect(problems('reorderLearningPlaylist', { portal: 'crm', playlist: 'Basics', ids: [VIDEO] })).toEqual([]);
    expect(problems('reorderLearningPlaylist', {})).toEqual(['ids', 'playlist', 'portal']);
  });

  it('asks for the video and the tick of a manual completion', () => {
    expect(problems('setLearningCompleted', { tutorial_id: VIDEO, completed: true })).toEqual([]);
    expect(problems('setLearningCompleted', {})).toEqual(['completed', 'tutorial_id']);
  });

  it('reads the library like the console’s table, filtered by portal and status', () => {
    expect(problems('learningVideosTable', {})).toEqual([]);
    expect(problems('learningVideosTable', { portal: 'crm', status: 'DRAFT', query: { page: 1, page_size: 25, search: 'calls' } })).toEqual([]);
    expect(problems('learningVideosTable', { status: 'DELETED' })).toEqual(['status']);
  });

  it('sends a video file up first, then names its public link when it adds or changes a video', () => {
    for (const field of ['createTutorial', 'updateTutorial']) {
      expect(tool(field).description).toContain('uploads_upload_file');
      const link = tool(field).inputSchema.properties?.input?.properties?.video_url?.description;
      expect(link).toContain('public_url uploads_upload_file answers with');
      expect(link).toContain('Never an upload_url');
    }
  });
});
