/**
 * The Media Library gate: all of marketing reads files, folders and what a
 * linked Drive folder holds; editors and managers add, change, move and remove
 * files and folders; nobody else does anything. The services are faked; only
 * the gate and what it hands the services are under test.
 */
jest.mock('@modules/crm/marketing/mediaAsset/mediaAsset.service', () => ({
  mediaAssetService: { table: jest.fn(), get: jest.fn(), add: jest.fn(), update: jest.fn(), move: jest.fn(), remove: jest.fn() },
}));
jest.mock('@modules/crm/marketing/mediaAsset/mediaFolder.service', () => ({
  mediaFolderService: { browse: jest.fn(), get: jest.fn(), create: jest.fn(), update: jest.fn(), remove: jest.fn(), driveFolder: jest.fn(), driveStatus: jest.fn() },
}));

import { makeContext } from '@test/harness';
import { mediaAssetService } from '../../mediaAsset.service';
import { mediaFolderService } from '../../mediaFolder.service';
import { mediaAssetResolvers } from '../../mediaAsset.resolver';

const svc = mediaAssetService as unknown as Record<string, jest.Mock>;
const folders = mediaFolderService as unknown as Record<string, jest.Mock>;
const Q = mediaAssetResolvers.Query;
const M = mediaAssetResolvers.Mutation;
const as = (role: string) => makeContext({ roles: [role] });

beforeEach(() => {
  for (const fn of [...Object.values(svc), ...Object.values(folders)]) fn.mockReset().mockResolvedValue({ id: 'x' });
});

describe('reading', () => {
  it.each(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR', 'MARKETING_READER'])('lets %s read the library, its folders and its Drive folders', async (role) => {
    await Q.mediaAssetsTable(null, { query: { page: 2 }, folder_id: 'f1', storage: 'VPS' }, as(role));
    await Q.mediaAsset(null, { id: 'a1' }, as(role));
    await Q.mediaLibraryBrowse(null, { folder_id: 'f1' }, as(role));
    await Q.mediaFolder(null, { id: 'f1' }, as(role));
    await Q.mediaLibraryDriveFolder(null, { folder_id: 'f1', drive_folder_id: 'd2' }, as(role));
    await Q.mediaLibraryDriveStatus(null, {}, as(role));
    expect(svc.table).toHaveBeenCalledWith({ page: 2 }, { folder_id: 'f1', storage: 'VPS' });
    expect(svc.get).toHaveBeenCalledWith('a1');
    expect(folders.browse).toHaveBeenCalledWith('f1');
    expect(folders.get).toHaveBeenCalledWith('f1');
    expect(folders.driveFolder).toHaveBeenCalledWith('f1', 'd2');
    expect(folders.driveStatus).toHaveBeenCalled();
  });

  it('turns away someone outside marketing, and a caller with no session', () => {
    expect(() => Q.mediaAssetsTable(null, {}, as('USER'))).toThrow('Access Denied');
    expect(() => Q.mediaAsset(null, { id: 'a1' }, makeContext(null))).toThrow();
    expect(() => Q.mediaLibraryBrowse(null, {}, as('USER'))).toThrow('Access Denied');
    expect(() => Q.mediaFolder(null, { id: 'f1' }, as('CRM_MANAGER'))).toThrow('Access Denied');
    expect(() => Q.mediaLibraryDriveFolder(null, { folder_id: 'f1' }, as('USER'))).toThrow('Access Denied');
    expect(() => Q.mediaLibraryDriveStatus(null, {}, makeContext(null))).toThrow();
    expect(svc.table).not.toHaveBeenCalled();
    expect(svc.get).not.toHaveBeenCalled();
    expect(folders.browse).not.toHaveBeenCalled();
    expect(folders.driveFolder).not.toHaveBeenCalled();
    expect(folders.driveStatus).not.toHaveBeenCalled();
  });
});

describe('changing', () => {
  it.each(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR'])('lets %s add, change, move and remove files and folders, filed under them', async (role) => {
    const ctx = as(role);
    const input = { name: 'Logo', kind: 'LOGO', url: 'https://ik.imagekit.io/d/l.png' };
    await M.addMediaAsset(null, { input }, ctx);
    await M.updateMediaAsset(null, { id: 'a1', input: { name: 'L', kind: 'LOGO', tags: [] } }, ctx);
    await M.moveMediaAssets(null, { input: { ids: ['a1'], folder_id: 'f1' } }, ctx);
    await M.deleteMediaAsset(null, { id: 'a1' }, ctx);
    await M.createMediaFolder(null, { input: { name: 'Logos', source: 'LIBRARY' } }, ctx);
    await M.updateMediaFolder(null, { id: 'f1', input: { name: 'Brand' } }, ctx);
    await M.deleteMediaFolder(null, { id: 'f1' }, ctx);
    const actor = expect.objectContaining({ id: ctx.user?.id });
    expect(svc.add).toHaveBeenCalledWith(input, actor, expect.objectContaining({ source: 'IMPORT' }));
    expect(svc.update).toHaveBeenCalledWith('a1', { name: 'L', kind: 'LOGO', tags: [] }, actor);
    expect(svc.move).toHaveBeenCalledWith({ ids: ['a1'], folder_id: 'f1' }, actor);
    expect(svc.remove).toHaveBeenCalledWith('a1', actor);
    expect(folders.create).toHaveBeenCalledWith({ name: 'Logos', source: 'LIBRARY' }, actor);
    expect(folders.update).toHaveBeenCalledWith('f1', { name: 'Brand' }, actor);
    expect(folders.remove).toHaveBeenCalledWith('f1', actor);
  });

  it.each(['MARKETING_READER', 'USER', 'CRM_MANAGER'])('refuses %s', (role) => {
    expect(() => M.addMediaAsset(null, { input: {} }, as(role))).toThrow('Access Denied');
    expect(() => M.updateMediaAsset(null, { id: 'a1', input: {} }, as(role))).toThrow('Access Denied');
    expect(() => M.moveMediaAssets(null, { input: {} }, as(role))).toThrow('Access Denied');
    expect(() => M.deleteMediaAsset(null, { id: 'a1' }, as(role))).toThrow('Access Denied');
    expect(() => M.createMediaFolder(null, { input: {} }, as(role))).toThrow('Access Denied');
    expect(() => M.updateMediaFolder(null, { id: 'f1', input: {} }, as(role))).toThrow('Access Denied');
    expect(() => M.deleteMediaFolder(null, { id: 'f1' }, as(role))).toThrow('Access Denied');
    expect(svc.add).not.toHaveBeenCalled();
    expect(svc.move).not.toHaveBeenCalled();
    expect(svc.remove).not.toHaveBeenCalled();
    expect(folders.create).not.toHaveBeenCalled();
    expect(folders.remove).not.toHaveBeenCalled();
  });
});
