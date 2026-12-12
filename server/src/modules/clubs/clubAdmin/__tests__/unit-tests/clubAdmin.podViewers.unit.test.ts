/**
 * Who opened a pod, at club-admin scope: the caller must administer the pod's
 * club before anything is read.
 */
const listPodViewers = jest.fn();
jest.mock('@modules/pods/pod/pod.views', () => ({ listPodViewers: (...a: unknown[]) => listPodViewers(...a) }));

import { clubAdminService } from '../../clubAdmin.service';
import { clubAdminResolvers } from '../../clubAdmin.resolver';
import { makeContext } from '@test/harness';

const Q = clubAdminResolvers.Query as Record<string, (...a: any[]) => Promise<any>>;
let guard: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  guard = jest.spyOn(clubAdminService, 'assertClubAdminForPod').mockResolvedValue(undefined as never);
});
afterEach(() => guard.mockRestore());

describe('clubAdminService.podViewers', () => {
  it("reads the viewers of a pod in the caller's club", async () => {
    listPodViewers.mockResolvedValue({ total_views: 2 });
    const actor = { id: 'ca', roles: ['USER'] };
    expect(await clubAdminService.podViewers(actor, 'pod-1', 3, 20)).toEqual({ total_views: 2 });
    expect(guard).toHaveBeenCalledWith(actor, 'pod-1');
    expect(listPodViewers).toHaveBeenCalledWith('pod-1', 3, 20);
  });

  it("reads nothing for a pod in somebody else's club", async () => {
    guard.mockRejectedValue(new Error('Not your club'));
    await expect(clubAdminService.podViewers({ id: 'ca', roles: [] }, 'pod-2')).rejects.toThrow('Not your club');
    expect(listPodViewers).not.toHaveBeenCalled();
  });
});

describe('clubAdminPodViewers', () => {
  it('needs a signed-in caller and passes them on as the actor', async () => {
    await expect((async () => Q.clubAdminPodViewers({}, { pod_doc_id: 'p' }, makeContext(null)))()).rejects.toThrow();
    listPodViewers.mockResolvedValue({ total_views: 0 });
    await Q.clubAdminPodViewers({}, { pod_doc_id: 'p', page: 1 }, makeContext({ id: 'ca', roles: ['USER'] }));
    expect(guard).toHaveBeenCalledWith({ id: 'ca', roles: ['USER'] }, 'p');
    expect(listPodViewers).toHaveBeenCalledWith('p', 1, undefined);
  });
});
