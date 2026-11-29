/**
 * The Media Library gate: all of marketing reads, editors and managers add,
 * change and remove images, and nobody else does anything. The service is
 * faked; only the gate and what it hands the service are under test.
 */
jest.mock('@modules/crm/marketing/mediaAsset/mediaAsset.service', () => ({
  mediaAssetService: { table: jest.fn(), get: jest.fn(), add: jest.fn(), update: jest.fn(), remove: jest.fn() },
}));

import { makeContext } from '@test/harness';
import { mediaAssetService } from '../../mediaAsset.service';
import { mediaAssetResolvers } from '../../mediaAsset.resolver';

const svc = mediaAssetService as unknown as Record<string, jest.Mock>;
const Q = mediaAssetResolvers.Query;
const M = mediaAssetResolvers.Mutation;
const as = (role: string) => makeContext({ roles: [role] });

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset().mockResolvedValue({ id: 'x' });
});

describe('reading', () => {
  it.each(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR', 'MARKETING_READER'])('lets %s read the library', async (role) => {
    await Q.mediaAssetsTable(null, { query: { page: 2 } }, as(role));
    await Q.mediaAsset(null, { id: 'a1' }, as(role));
    expect(svc.table).toHaveBeenCalledWith({ page: 2 });
    expect(svc.get).toHaveBeenCalledWith('a1');
  });

  it('turns away someone outside marketing, and a caller with no session', () => {
    expect(() => Q.mediaAssetsTable(null, {}, as('USER'))).toThrow('Access Denied');
    expect(() => Q.mediaAsset(null, { id: 'a1' }, makeContext(null))).toThrow();
    expect(svc.table).not.toHaveBeenCalled();
    expect(svc.get).not.toHaveBeenCalled();
  });
});

describe('changing', () => {
  it.each(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR'])('lets %s add, change and remove, filed under them', async (role) => {
    const ctx = as(role);
    const input = { name: 'Logo', kind: 'LOGO', url: 'https://ik.imagekit.io/d/l.png' };
    await M.addMediaAsset(null, { input }, ctx);
    await M.updateMediaAsset(null, { id: 'a1', input: { name: 'L', kind: 'LOGO', tags: [] } }, ctx);
    await M.deleteMediaAsset(null, { id: 'a1' }, ctx);
    const actor = expect.objectContaining({ id: ctx.user?.id });
    expect(svc.add).toHaveBeenCalledWith(input, actor);
    expect(svc.update).toHaveBeenCalledWith('a1', { name: 'L', kind: 'LOGO', tags: [] }, actor);
    expect(svc.remove).toHaveBeenCalledWith('a1', actor);
  });

  it.each(['MARKETING_READER', 'USER', 'CRM_MANAGER'])('refuses %s', (role) => {
    expect(() => M.addMediaAsset(null, { input: {} }, as(role))).toThrow('Access Denied');
    expect(() => M.updateMediaAsset(null, { id: 'a1', input: {} }, as(role))).toThrow('Access Denied');
    expect(() => M.deleteMediaAsset(null, { id: 'a1' }, as(role))).toThrow('Access Denied');
    expect(svc.add).not.toHaveBeenCalled();
    expect(svc.remove).not.toHaveBeenCalled();
  });
});
