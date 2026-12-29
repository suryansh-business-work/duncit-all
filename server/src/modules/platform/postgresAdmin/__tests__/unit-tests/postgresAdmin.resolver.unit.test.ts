import { getUrlConfigs } from '@config/url-configs';
import { makeContext } from '@test/harness';
import { postgresAdminResolvers } from '../../postgresAdmin.resolver';
import { postgresAdminService as service } from '../../postgresAdmin.service';

jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn() }));
jest.mock('../../../tech/tech.resolver', () => ({ TECH_EXEC: ['SUPER_ADMIN'], TECH_MANAGE: ['SUPER_ADMIN', 'TECH_MANAGER'] }));
jest.mock('../../postgresAdmin.service', () => ({
  postgresAdminService: Object.fromEntries(['storage', 'tables', 'backups', 'copies', 'settings', 'job', 'runBackup', 'saveSettings', 'deleteBackup', 'backup', 'clone', 'deleteCopy'].map((name) => [name, jest.fn()])),
}));

type Resolver = (parent: unknown, args: unknown, ctx: unknown) => unknown;
const Q = postgresAdminResolvers.Query as Record<string, Resolver>;
const M = postgresAdminResolvers.Mutation as Record<string, Resolver>;
const root = makeContext({ id: 'u1', email: 'root@example.com', roles: ['SUPER_ADMIN'] });
const noMail = makeContext({ id: 'u4', roles: ['SUPER_ADMIN'] });
const tech = makeContext({ id: 'u2', roles: ['TECH_MANAGER'] });
const finance = makeContext({ id: 'u3', roles: ['FINANCE_MANAGER'] });
const query = { page: 2 };

it.each([
  ['postgresStorage', {}, 'storage', []],
  ['postgresTableSizes', { query }, 'tables', [query]],
])('%s is for whoever runs the servers', (name, args, method, given) => {
  Q[name](null, args, tech);
  expect(service[method as 'storage']).toHaveBeenCalledWith(...(given as []));
  expect(() => Q[name](null, args, finance)).toThrow('Access Denied');
});

it.each([
  ['Query', 'postgresBackups', { query }, 'backups', [query]],
  ['Query', 'postgresCopies', { query }, 'copies', [query]],
  ['Query', 'postgresBackupSettings', {}, 'settings', []],
  ['Query', 'postgresJob', {}, 'job', []],
  ['Mutation', 'runPostgresBackup', {}, 'runBackup', ['root@example.com']],
  ['Mutation', 'savePostgresBackupSettings', { input: { keepLast: 3 } }, 'saveSettings', [{ keepLast: 3 }]],
  ['Mutation', 'deletePostgresBackup', { name: 'b' }, 'deleteBackup', ['b']],
  ['Mutation', 'clonePostgresDatabase', { input: { name: 'c' } }, 'clone', [{ name: 'c' }, 'root@example.com']],
  ['Mutation', 'deletePostgresCopy', { name: 'c' }, 'deleteCopy', ['c']],
])('%s.%s is for the highest role alone', (type, name, args, method, given) => {
  const resolver = (type === 'Query' ? Q : M)[name];
  expect(() => resolver(null, args, tech)).toThrow('Access Denied');
  expect(service[method as 'job']).not.toHaveBeenCalled();
  resolver(null, args, root);
  expect(service[method as 'job']).toHaveBeenCalledWith(...(given as []));
});

it('writes down who it was by their id when they have no address', () => {
  M.runPostgresBackup(null, {}, noMail);
  expect(service.runBackup).toHaveBeenCalledWith('u4');
});

it('gives a link to one backup that is there', async () => {
  (service.backup as jest.Mock).mockResolvedValue({ name: 'finance_x-20261228T204500Z.dump' });
  (getUrlConfigs as jest.Mock).mockResolvedValue({ serverUrl: 'https://server.example.com/' });
  const link = (await M.requestPostgresBackupDownload(null, { name: 'b' }, root)) as { url: string };
  expect(link).toEqual({ url: expect.stringMatching(/^https:\/\/server\.example\.com\/postgres-backups\/download\?token=.+/), fileName: 'finance_x-20261228T204500Z.dump', expiresInSeconds: 300 });
  await expect(M.requestPostgresBackupDownload(null, { name: 'b' }, tech)).rejects.toThrow('Access Denied');
});
