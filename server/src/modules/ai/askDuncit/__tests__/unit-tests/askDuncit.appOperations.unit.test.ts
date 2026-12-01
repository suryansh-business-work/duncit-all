/**
 * The list of operations a member's assistant may use is the list the member
 * apps send. An app that starts (or stops) sending one fails here until the
 * list is generated again, so the assistant cannot fall behind the app.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '@microservices/mcp/catalog/catalog';
import { APP_OPERATIONS } from '../../mcp/appOperations.generated';

const REPO_ROOT = path.resolve(__dirname, '../../../../../../..');

it('matches what the apps send today', () => {
  const script = path.join(REPO_ROOT, 'scripts/generate-ask-duncit-app-operations.mjs');
  expect(execFileSync(process.execPath, [script, '--check'], { cwd: REPO_ROOT, encoding: 'utf8' })).toContain('matches the apps');
}, 60_000);

it('names operations the API has', () => {
  registerCatalogSource({ typeDefsByModule, resolvers });
  const { schema } = getCatalog();
  const roots = { QUERY: schema.getQueryType()?.getFields() ?? {}, MUTATION: schema.getMutationType()?.getFields() ?? {} };
  const unknown = [...APP_OPERATIONS].filter((operation) => {
    const [kind, field] = operation.split(':') as ['QUERY' | 'MUTATION', string];
    return !(field in roots[kind]);
  });
  expect(unknown).toEqual([]);
});
