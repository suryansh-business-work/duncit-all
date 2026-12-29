import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { needsConfirmation } from '../../catalog/risk';
import { checkArguments } from '../../execute/schema-check';
import type { GraphQLTool } from '../../tools/tool.types';

/**
 * Tech › Database › PostgreSQL on MCP: a tool for each thing the page does, a yes
 * before anything is copied or deleted, and no link to a whole database.
 */
registerCatalogSource({ typeDefsByModule, resolvers });
const tools = getCatalog().tools.filter((each): each is GraphQLTool => each.source === 'graphql' && each.module === 'postgresAdminTypeDefs');
const named = (want: (tool: GraphQLTool) => boolean) => tools.filter(want).map(({ name }) => name).sort();

it('has a tool for each thing to look at, and for each thing to do', () => {
  expect(named(({ risk }) => risk === 'READ')).toEqual([
    'tech_postgres_backup_settings', 'tech_postgres_backups', 'tech_postgres_copies', 'tech_postgres_job', 'tech_postgres_storage', 'tech_postgres_table_sizes',
  ]);
  expect(named(({ risk }) => risk !== 'READ')).toEqual([
    'tech_clone_postgres_database', 'tech_delete_postgres_backup', 'tech_delete_postgres_copy', 'tech_run_postgres_backup', 'tech_save_postgres_backup_settings',
  ]);
});

it('asks for a yes before it copies or deletes', () => {
  expect(named(({ kind, field }) => needsConfirmation(kind, field))).toEqual(['tech_clone_postgres_database', 'tech_delete_postgres_backup', 'tech_delete_postgres_copy']);
});

it('refuses a schedule with something missing or unknown, and says what', () => {
  const save = tools.find(({ name }) => name === 'tech_save_postgres_backup_settings')!;
  const wrong = checkArguments(save.inputSchema, { input: { enabled: true, frequency: 'HOURLY', timeOfDay: '02:15', weekday: 0 }, mcp_reason: 'a test' }, true).map(({ path }) => path);
  expect(wrong.sort()).toEqual(['input.frequency', 'input.keepLast']);
});
