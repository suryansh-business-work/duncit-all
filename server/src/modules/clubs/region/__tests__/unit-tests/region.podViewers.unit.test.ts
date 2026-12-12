/**
 * Who opened a pod, at regional scope: the manager's region is checked before
 * anything is read, and the role is what lets them ask at all.
 */
const assertRegionPod = jest.fn();
const listPodViewers = jest.fn();

jest.mock('../../region.scope', () => ({
  ...jest.requireActual('../../region.scope'),
  assertRegionPod: (...a: unknown[]) => assertRegionPod(...a),
}));
jest.mock('@modules/pods/pod/pod.views', () => ({ listPodViewers: (...a: unknown[]) => listPodViewers(...a) }));

import { regionPodService } from '../../region.pod';
import { regionResolvers } from '../../region.resolver';
import { makeContext } from '@test/harness';

const Q = regionResolvers.Query as Record<string, (...a: any[]) => Promise<any>>;

beforeEach(() => jest.resetAllMocks());

describe('regionPodService.podViewers', () => {
  it("reads the viewers of a pod in the manager's region", async () => {
    listPodViewers.mockResolvedValue({ total_views: 3 });
    expect(await regionPodService.podViewers('mgr', 'pod-1', 2, 10)).toEqual({ total_views: 3 });
    expect(assertRegionPod).toHaveBeenCalledWith('mgr', 'pod-1');
    expect(listPodViewers).toHaveBeenCalledWith('pod-1', 2, 10);
  });

  it("reads nothing for a pod outside the region", async () => {
    assertRegionPod.mockRejectedValue(Object.assign(new Error('Access Denied'), { extensions: { code: 'FORBIDDEN' } }));
    await expect(regionPodService.podViewers('mgr', 'other-pod')).rejects.toThrow('Access Denied');
    expect(listPodViewers).not.toHaveBeenCalled();
  });
});

describe('regionPodViewers', () => {
  it('needs the regional role, then asks with the caller as the manager', async () => {
    await expect((async () => Q.regionPodViewers({}, { pod_doc_id: 'p' }, makeContext({ id: 'u', roles: ['USER'] })))()).rejects.toThrow();
    expect(listPodViewers).not.toHaveBeenCalled();
    listPodViewers.mockResolvedValue({ total_views: 1 });
    const ctx = makeContext({ id: 'mgr', roles: ['REGIONAL_CLUB_ADMIN'] });
    expect(await Q.regionPodViewers({}, { pod_doc_id: 'p', page: 1, page_size: 5 }, ctx)).toEqual({ total_views: 1 });
    expect(assertRegionPod).toHaveBeenCalledWith('mgr', 'p');
    expect(listPodViewers).toHaveBeenCalledWith('p', 1, 5);
  });
});
