import type { GraphQLContext } from '@context';
import { googleDriveAccounts } from '../../googleDrive.accounts';
import { googleDriveResolvers } from '../../googleDrive.resolver';
import { googleDriveService } from '../../googleDrive.service';

jest.mock('../../googleDrive.accounts', () => ({
  googleDriveAccounts: { list: jest.fn(), connectUrl: jest.fn(), setDefault: jest.fn(), disconnect: jest.fn() },
}));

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
    folderTree: jest.fn(),
    mediaStats: jest.fn(),
    duplicates: jest.fn(),
    storage: jest.fn(),
    diagnostics: jest.fn(),
    upload: jest.fn(),
    importToMediaLibrary: jest.fn(),
  },
}));

/** A Validation failed refusal whose field errors include this message. */
const invalidWith = (message: string) => ({ extensions: { code: 'BAD_USER_INPUT', errors: expect.arrayContaining([expect.stringContaining(message)]) } });
const service = googleDriveService as unknown as Record<string, jest.Mock>;
const accounts = googleDriveAccounts as unknown as Record<string, jest.Mock>;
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
  ['googleDriveAccounts', Query.googleDriveAccounts, {}],
  ['googleDriveMyDrive', Query.googleDriveMyDrive, { kind: 'VIDEO' }],
  ['googleDriveSharedWithMe', Query.googleDriveSharedWithMe, { page_size: 10 }],
  ['googleDriveFolderTree', Query.googleDriveFolderTree, { input: { folder: 'f' } }],
  ['googleDriveMediaStats', Query.googleDriveMediaStats, {}],
  ['googleDriveDuplicates', Query.googleDriveDuplicates, { max_groups: 5 }],
  ['googleDriveStorage', Query.googleDriveStorage, {}],
  ['googleDriveDiagnostics', Query.googleDriveDiagnostics, {}],
];
const EDITS: [string, Resolver, object][] = [
  ['createGoogleDriveFolder', Mutation.createGoogleDriveFolder, { name: 'n', parent: 'p' }],
  ['renameGoogleDriveFile', Mutation.renameGoogleDriveFile, { file: 'f', name: 'n' }],
  ['copyGoogleDriveFile', Mutation.copyGoogleDriveFile, { file: 'f', name: null, to_folder: 't' }],
  ['uploadGoogleDriveFile', Mutation.uploadGoogleDriveFile, { input: { url: 'u', folder: 'f' } }],
];
/** Adds to the Media Library too: Drive editors who may also edit the library. */
const IMPORTS: [string, Resolver, object][] = [['importGoogleDriveFilesToMediaLibrary', Mutation.importGoogleDriveFilesToMediaLibrary, { input: { files: ['f'] } }]];
const MANAGED: [string, Resolver, object][] = [
  ['moveGoogleDriveFile', Mutation.moveGoogleDriveFile, { file: 'f', to_folder: 't' }],
  ['shareGoogleDriveFile', Mutation.shareGoogleDriveFile, { input: { file: 'f' } }],
  ['removeGoogleDrivePermission', Mutation.removeGoogleDrivePermission, { file: 'f', permission_id: 'p' }],
  ['trashGoogleDriveFile', Mutation.trashGoogleDriveFile, { file: 'f' }],
  ['restoreGoogleDriveFile', Mutation.restoreGoogleDriveFile, { file: 'f' }],
  ['startGoogleDriveConnect', Mutation.startGoogleDriveConnect, { login_hint: 'a@duncit.test' }],
  ['setGoogleDriveDefaultAccount', Mutation.setGoogleDriveDefaultAccount, { account: 'SERVICE_ACCOUNT' }],
  ['disconnectGoogleDriveAccount', Mutation.disconnectGoogleDriveAccount, { account_id: 'acc1' }],
];
const ALL = [...READS, ...EDITS, ...MANAGED, ...IMPORTS];
const DRIVE_WIDE = [...READS, ...EDITS, ...MANAGED];

beforeEach(() => {
  jest.clearAllMocks();
  for (const fn of [...Object.values(service), ...Object.values(accounts)]) fn.mockResolvedValue('done');
});

describe('who may use the Drive manager', () => {
  it.each(ALL)('%s needs a signed-in person', (_name, resolve, args) => {
    expect(() => resolve(null, args, ctxAs(null))).toThrow();
  });

  it.each(ALL)('%s is refused to a role outside Marketing and AI', (_name, resolve, args) => {
    expect(() => resolve(null, args, ctxAs('TECH_MANAGER'))).toThrow('Access Denied');
  });

  it.each([...READS, ...EDITS, ...IMPORTS])('%s is open to a Marketing editor', async (_name, resolve, args) => {
    await expect(resolve(null, args, ctxAs('MARKETING_EDITOR'))).resolves.toBe('done');
  });

  it.each(MANAGED)('%s is for managers, not a Marketing editor', (_name, resolve, args) => {
    expect(() => resolve(null, args, ctxAs('MARKETING_EDITOR'))).toThrow('Access Denied');
  });

  it.each(['SUPER_ADMIN', 'MARKETING_MANAGER'])('every field is open to %s', async (role) => {
    const answers = await Promise.all(ALL.map(([, resolve, args]) => resolve(null, args, ctxAs(role))));
    expect(answers).toEqual(ALL.map(() => 'done'));
  });

  it('every Drive field is open to an AI manager, but not an import into the Media Library it cannot edit', async () => {
    const answers = await Promise.all(DRIVE_WIDE.map(([, resolve, args]) => resolve(null, args, ctxAs('AI_MANAGER'))));
    expect(answers).toEqual(DRIVE_WIDE.map(() => 'done'));
    expect(() => Mutation.importGoogleDriveFilesToMediaLibrary(null, { input: { files: ['f'] } }, ctxAs('AI_MANAGER'))).toThrow('Access Denied');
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

describe('the new Drive fields', () => {
  const ctx = ctxAs('MARKETING_MANAGER');
  const actor = 'id-MARKETING_MANAGER';

  it('narrows My Drive and Shared with me with their scope, keeping the paging', async () => {
    await Query.googleDriveMyDrive(null, { kind: 'VIDEO', page_size: 5, page_token: 't' }, ctx);
    await Query.googleDriveSharedWithMe(null, {}, ctx);
    expect(service.search).toHaveBeenNthCalledWith(1, { kind: 'VIDEO', page_size: 5, page_token: 't', scope: 'MY_DRIVE' });
    expect(service.search).toHaveBeenNthCalledWith(2, { scope: 'SHARED_WITH_ME' });
  });

  it('passes the walks, counts and checks through', async () => {
    await Query.googleDriveFolderTree(null, { input: { folder: 'f' } }, ctx);
    await Query.googleDriveMediaStats(null, { input: { kind: 'VIDEO' } }, ctx);
    await Query.googleDriveDuplicates(null, { input: null, max_groups: 3 }, ctx);
    await Query.googleDriveStorage(null, {}, ctx);
    await Query.googleDriveDiagnostics(null, {}, ctx);
    await Query.googleDriveAccounts(null, {}, ctx);
    expect(service.folderTree).toHaveBeenCalledWith({ folder: 'f' });
    expect(service.mediaStats).toHaveBeenCalledWith({ kind: 'VIDEO' });
    expect(service.duplicates).toHaveBeenCalledWith(null, 3);
    expect(service.storage).toHaveBeenCalled();
    expect(service.diagnostics).toHaveBeenCalled();
    expect(accounts.list).toHaveBeenCalled();
  });

  it('starts a connection as the manager, with the address to pre-fill', async () => {
    await expect(Mutation.startGoogleDriveConnect(null, { login_hint: ' a@duncit.test ' }, ctx)).resolves.toBe('done');
    expect(accounts.connectUrl).toHaveBeenCalledWith(actor, 'a@duncit.test');
  });

  it('switches the default and disconnects, with the person who asked', async () => {
    await Mutation.setGoogleDriveDefaultAccount(null, { account: 'SERVICE_ACCOUNT' }, ctx);
    await Mutation.disconnectGoogleDriveAccount(null, { account_id: 'acc1' }, ctx);
    expect(accounts.setDefault).toHaveBeenCalledWith('SERVICE_ACCOUNT', actor);
    expect(accounts.disconnect).toHaveBeenCalledWith('acc1', actor);
  });

  it('refuses an empty account before touching any account', async () => {
    await expect(Mutation.setGoogleDriveDefaultAccount(null, { account: '  ' }, ctx)).rejects.toMatchObject(invalidWith('account: give an account id, or SERVICE_ACCOUNT.'));
    expect(accounts.setDefault).not.toHaveBeenCalled();
  });

  it('uploads and imports with the person who asked, the import with its upload record', async () => {
    await Mutation.uploadGoogleDriveFile(null, { input: { url: 'u', folder: 'f' } }, ctx);
    await Mutation.importGoogleDriveFilesToMediaLibrary(null, { input: { files: ['f'] } }, ctx);
    expect(service.upload).toHaveBeenCalledWith({ url: 'u', folder: 'f' }, actor);
    expect(service.importToMediaLibrary).toHaveBeenCalledWith({ files: ['f'] }, actor, expect.objectContaining({ userId: actor, source: 'IMPORT' }));
  });
});
