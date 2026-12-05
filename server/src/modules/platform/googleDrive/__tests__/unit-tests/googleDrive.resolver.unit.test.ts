import type { GraphQLContext } from '@context';
import { googleDriveResolvers } from '../../googleDrive.resolver';
import { googleDriveService } from '../../googleDrive.service';

jest.mock('../../googleDrive.service', () => ({
  googleDriveService: {
    status: jest.fn(),
    search: jest.fn(),
    file: jest.fn(),
    permissions: jest.fn(),
    sharedDrives: jest.fn(),
    createFolder: jest.fn(),
    rename: jest.fn(),
    copy: jest.fn(),
    move: jest.fn(),
    share: jest.fn(),
    removePermission: jest.fn(),
    setTrashed: jest.fn(),
  },
}));

const service = googleDriveService as unknown as Record<string, jest.Mock>;
const { Query, Mutation } = googleDriveResolvers;

const ctxAs = (role: string | null): GraphQLContext =>
  ({ user: role ? { id: `id-${role}`, email: 'a@duncit.com', roles: [role] } : null }) as unknown as GraphQLContext;

type Resolver = (parent: unknown, args: any, ctx: GraphQLContext) => unknown;

const READS: [string, Resolver, object][] = [
  ['googleDriveStatus', Query.googleDriveStatus, {}],
  ['googleDriveSearch', Query.googleDriveSearch, { input: { name: 'x' } }],
  ['googleDriveFile', Query.googleDriveFile, { file: 'f' }],
  ['googleDrivePermissions', Query.googleDrivePermissions, { file: 'f' }],
  ['googleSharedDrives', Query.googleSharedDrives, {}],
];
const EDITS: [string, Resolver, object][] = [
  ['createGoogleDriveFolder', Mutation.createGoogleDriveFolder, { name: 'n', parent: 'p' }],
  ['renameGoogleDriveFile', Mutation.renameGoogleDriveFile, { file: 'f', name: 'n' }],
  ['copyGoogleDriveFile', Mutation.copyGoogleDriveFile, { file: 'f', name: null, to_folder: 't' }],
];
const MANAGED: [string, Resolver, object][] = [
  ['moveGoogleDriveFile', Mutation.moveGoogleDriveFile, { file: 'f', to_folder: 't' }],
  ['shareGoogleDriveFile', Mutation.shareGoogleDriveFile, { input: { file: 'f' } }],
  ['removeGoogleDrivePermission', Mutation.removeGoogleDrivePermission, { file: 'f', permission_id: 'p' }],
  ['trashGoogleDriveFile', Mutation.trashGoogleDriveFile, { file: 'f' }],
  ['restoreGoogleDriveFile', Mutation.restoreGoogleDriveFile, { file: 'f' }],
];
const ALL = [...READS, ...EDITS, ...MANAGED];

beforeEach(() => {
  jest.clearAllMocks();
  for (const fn of Object.values(service)) fn.mockResolvedValue('done');
});

describe('who may use the Drive manager', () => {
  it.each(ALL)('%s needs a signed-in person', (_name, resolve, args) => {
    expect(() => resolve(null, args, ctxAs(null))).toThrow();
  });

  it.each(ALL)('%s is refused to a role outside Marketing and AI', (_name, resolve, args) => {
    expect(() => resolve(null, args, ctxAs('TECH_MANAGER'))).toThrow('Access Denied');
  });

  it.each([...READS, ...EDITS])('%s is open to a Marketing editor', async (_name, resolve, args) => {
    await expect(resolve(null, args, ctxAs('MARKETING_EDITOR'))).resolves.toBe('done');
  });

  it.each(MANAGED)('%s is for managers, not a Marketing editor', (_name, resolve, args) => {
    expect(() => resolve(null, args, ctxAs('MARKETING_EDITOR'))).toThrow('Access Denied');
  });

  it.each(['SUPER_ADMIN', 'MARKETING_MANAGER', 'AI_MANAGER'])('every field is open to %s', async (role) => {
    const answers = await Promise.all(ALL.map(([, resolve, args]) => resolve(null, args, ctxAs(role))));
    expect(answers).toEqual(ALL.map(() => 'done'));
  });
});

describe('what each field hands the service', () => {
  const ctx = ctxAs('MARKETING_MANAGER');
  const actor = 'id-MARKETING_MANAGER';

  it('passes reads through as they came', async () => {
    await Query.googleDriveSearch(null, { input: { name: 'x' } }, ctx);
    await Query.googleDriveFile(null, { file: 'f' }, ctx);
    await Query.googleDrivePermissions(null, { file: 'f' }, ctx);
    expect(service.search).toHaveBeenCalledWith({ name: 'x' });
    expect(service.file).toHaveBeenCalledWith('f');
    expect(service.permissions).toHaveBeenCalledWith('f');
  });

  it('passes every change with the person who asked', async () => {
    await Mutation.createGoogleDriveFolder(null, { name: 'n', parent: 'p' }, ctx);
    await Mutation.renameGoogleDriveFile(null, { file: 'f', name: 'n' }, ctx);
    await Mutation.copyGoogleDriveFile(null, { file: 'f', name: 'c', to_folder: null }, ctx);
    await Mutation.moveGoogleDriveFile(null, { file: 'f', to_folder: 't' }, ctx);
    await Mutation.shareGoogleDriveFile(null, { input: { file: 'f' } }, ctx);
    await Mutation.removeGoogleDrivePermission(null, { file: 'f', permission_id: 'p' }, ctx);
    await Mutation.trashGoogleDriveFile(null, { file: 'f' }, ctx);
    await Mutation.restoreGoogleDriveFile(null, { file: 'f' }, ctx);
    expect(service.createFolder).toHaveBeenCalledWith('n', 'p', actor);
    expect(service.rename).toHaveBeenCalledWith('f', 'n', actor);
    expect(service.copy).toHaveBeenCalledWith('f', 'c', null, actor);
    expect(service.move).toHaveBeenCalledWith('f', 't', actor);
    expect(service.share).toHaveBeenCalledWith({ file: 'f' }, actor);
    expect(service.removePermission).toHaveBeenCalledWith('f', 'p', actor);
    expect(service.setTrashed).toHaveBeenNthCalledWith(1, 'f', true, actor);
    expect(service.setTrashed).toHaveBeenNthCalledWith(2, 'f', false, actor);
  });
});
