/**
 * The Banners gate: all of marketing reads banners and looks pods up;
 * editors and managers make, change and delete them; nobody else does
 * anything. The service is faked; only the gate and what it hands the service
 * are under test.
 */
jest.mock('@modules/crm/marketing/podBanner/podBanner.service', () => ({
  podBannerService: {
    table: jest.fn(),
    get: jest.fn(),
    target: jest.fn(),
    canvas: jest.fn(),
    create: jest.fn(),
    design: jest.fn(),
    update: jest.fn(),
    updateDesign: jest.fn(),
    remove: jest.fn(),
  },
}));

import { makeContext } from '@test/harness';
import { podBannerService } from '../../podBanner.service';
import { podBannerResolvers } from '../../podBanner.resolver';

const svc = podBannerService as unknown as Record<string, jest.Mock>;
const Q = podBannerResolvers.Query;
const M = podBannerResolvers.Mutation;
const as = (role: string) => makeContext({ roles: [role] });

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset().mockResolvedValue({ id: 'x' });
});

describe('reading', () => {
  it.each(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR', 'MARKETING_READER'])('lets %s read banners, look a pod up and read a canvas', async (role) => {
    await Q.podBannersTable(null, { query: { search: 'jam' } }, as(role));
    await Q.podBanner(null, { id: 'b1' }, as(role));
    await Q.podBannerTarget(null, { link: 'https://duncit.com/aB3xY9Zq' }, as(role));
    await Q.podBannerCanvas(null, { size: 'STORY' }, as(role));
    expect(svc.table).toHaveBeenCalledWith({ search: 'jam' });
    expect(svc.get).toHaveBeenCalledWith('b1');
    expect(svc.target).toHaveBeenCalledWith('https://duncit.com/aB3xY9Zq');
    expect(svc.canvas).toHaveBeenCalledWith('STORY');
  });

  it('turns away someone outside marketing', () => {
    expect(() => Q.podBannersTable(null, {}, as('USER'))).toThrow('Access Denied');
    expect(() => Q.podBannerTarget(null, { link: 'x' }, as('VENUE_OWNER'))).toThrow('Access Denied');
    expect(() => Q.podBannerCanvas(null, { size: 'SQUARE' }, makeContext(null))).toThrow();
    expect(svc.target).not.toHaveBeenCalled();
  });
});

describe('making and changing', () => {
  it.each(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR'])('lets %s make, change and delete banners, filed under them', async (role) => {
    const ctx = as(role);
    const actor = expect.objectContaining({ id: ctx.user?.id });
    await M.createPodBanner(null, { input: { pod: 'p', size: 'SQUARE' } }, ctx);
    await M.designPodBanner(null, { input: { pod: 'p', size: 'SQUARE', design_json: '{}' } }, ctx);
    await M.updatePodBanner(null, { id: 'b1', input: { size: 'STORY' } }, ctx);
    await M.updatePodBannerDesign(null, { id: 'b2', design_json: '{"a":1}' }, ctx);
    await M.deletePodBanner(null, { id: 'b3' }, ctx);
    expect(svc.create).toHaveBeenCalledWith({ pod: 'p', size: 'SQUARE' }, actor);
    expect(svc.design).toHaveBeenCalledWith({ pod: 'p', size: 'SQUARE', design_json: '{}' }, actor);
    expect(svc.update).toHaveBeenCalledWith('b1', { size: 'STORY' }, actor);
    expect(svc.updateDesign).toHaveBeenCalledWith('b2', '{"a":1}', actor);
    expect(svc.remove).toHaveBeenCalledWith('b3');
  });

  it.each(['MARKETING_READER', 'USER', 'CRM_MANAGER'])('refuses %s every change', (role) => {
    const ctx = as(role);
    expect(() => M.createPodBanner(null, { input: {} }, ctx)).toThrow('Access Denied');
    expect(() => M.designPodBanner(null, { input: {} }, ctx)).toThrow('Access Denied');
    expect(() => M.updatePodBanner(null, { id: 'b1', input: {} }, ctx)).toThrow('Access Denied');
    expect(() => M.updatePodBannerDesign(null, { id: 'b1', design_json: '{}' }, ctx)).toThrow('Access Denied');
    expect(() => M.deletePodBanner(null, { id: 'b1' }, ctx)).toThrow('Access Denied');
    for (const fn of Object.values(svc)) expect(fn).not.toHaveBeenCalled();
  });
});
