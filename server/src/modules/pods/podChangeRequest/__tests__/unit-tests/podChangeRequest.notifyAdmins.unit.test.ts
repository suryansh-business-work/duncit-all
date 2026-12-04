/**
 * The admins' change-request nudge lands in the member bell (mWeb and the
 * app), while the queue lives on the Pods console — so its link must be the
 * console's absolute URL, not a bare path those apps cannot open.
 */
jest.mock('@observability/log', () => ({
  logs: { server: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } },
}));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn() }));
jest.mock('@modules/engagement/notification/notification.service', () => ({
  notificationService: { create: jest.fn() },
}));
jest.mock('@modules/access/user/user.model', () => ({ UserModel: { find: jest.fn() } }));

import { logs } from '@observability/log';
import { getUrlConfigs } from '@config/url-configs';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { UserModel } from '@modules/access/user/user.model';
import { notifyAdmins } from '../../podChangeRequest.notify';

const urls = getUrlConfigs as jest.Mock;
const create = notificationService.create as jest.Mock;
const find = UserModel.find as unknown as jest.Mock;
const logError = logs.server.error as jest.Mock;

function adminsAre(ids: string[]) {
  const lean = jest.fn().mockResolvedValue(ids.map((_id) => ({ _id })));
  const limit = jest.fn(() => ({ lean }));
  const select = jest.fn(() => ({ limit }));
  find.mockReturnValue({ select });
}

beforeEach(() => jest.clearAllMocks());

describe('notifyAdmins', () => {
  it('links the Pods console change-request queue by its absolute URL', async () => {
    adminsAre(['a1', 'a2']);
    urls.mockResolvedValue({ podsUrl: 'https://pods.staging.example.com/' });

    await notifyAdmins('Change Request filed', 'CR-1 is waiting.');

    expect(create).toHaveBeenCalledWith({
      title: 'Change Request filed',
      body: 'CR-1 is waiting.',
      link_url: 'https://pods.staging.example.com/pods/change-requests',
      scope: 'USER',
      target_user_ids: ['a1', 'a2'],
    });
  });

  it('writes nothing when no admin is active', async () => {
    adminsAre([]);
    urls.mockResolvedValue({ podsUrl: 'https://pods.duncit.com' });

    await notifyAdmins('t', 'b');

    expect(create).not.toHaveBeenCalled();
  });

  it('logs and swallows a failed write, so the request itself still succeeds', async () => {
    adminsAre(['a1']);
    urls.mockResolvedValue({ podsUrl: 'https://pods.duncit.com' });
    create.mockRejectedValue(new Error('inbox down'));

    await expect(notifyAdmins('t', 'b')).resolves.toBeUndefined();

    expect(logError).toHaveBeenCalledWith('podChangeRequest', 'notifyAdmins', { error: expect.any(Error) });
  });
});
