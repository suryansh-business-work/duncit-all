/** Every address the portal directory hands out belongs to the server's own environment. */
import type { AuthUser } from '@context';
import { ApprovalRequestModel } from '@modules/approval/approval.model';
import { UserModel } from '@modules/access/user/user.model';
import { sendPortalAccessApprovedEmail } from '@services/email/email.service';
import { portalAccessService } from '../../portalAccess.service';

jest.mock('@modules/access/user/effective-roles', () => ({ effectiveRoleKeys: jest.fn().mockResolvedValue([]) }));
jest.mock('@services/email/email.service', () => ({
  sendPortalAccessApprovedEmail: jest.fn().mockResolvedValue(undefined),
  sendPortalAccessDeclinedEmail: jest.fn().mockResolvedValue(undefined),
}));

const user = { id: 'u1', email: 'asha@example.com' } as AuthUser;
const before = process.env.APP_ENV;
const answer = (value: unknown) => {
  const query = { sort: () => query, select: () => query, lean: async () => value };
  return query as never;
};

beforeEach(() => {
  jest.spyOn(ApprovalRequestModel, 'find').mockReturnValue(answer([]));
  jest.spyOn(ApprovalRequestModel, 'exists').mockResolvedValue(null as never);
  jest.spyOn(ApprovalRequestModel, 'create').mockResolvedValue({} as never);
  jest.spyOn(UserModel, 'findById').mockReturnValue(answer(null));
});
afterEach(() => {
  jest.restoreAllMocks();
  if (before === undefined) delete process.env.APP_ENV;
  else process.env.APP_ENV = before;
});

describe.each([
  ['staging', 'https://staging.crm.duncit.com/', /^https:\/\/staging\./],
  ['production', 'https://crm.duncit.com/', /^https:\/\/(?!staging\.)/],
])('on %s', (environment, crm, own) => {
  beforeEach(() => {
    process.env.APP_ENV = environment;
  });

  it('the directory lists only its own addresses', async () => {
    const portals = await portalAccessService.directory(user);
    expect(portals.find((portal) => portal.key === 'crm')?.url).toBe(crm);
    expect(portals.filter((portal) => !own.test(portal.url))).toEqual([]);
  });

  it('a request for access names its own address', async () => {
    expect((await portalAccessService.requestAccess(user, 'crm')).url).toBe(crm);
    const saved = (ApprovalRequestModel.create as jest.Mock).mock.calls[0][0];
    expect(saved.details).toContainEqual({ label: 'Portal URL', value: crm });
  });

  it('the approval email links to its own address', async () => {
    await portalAccessService.applyDecision({ target_id: 'crm', subject_email: user.email }, 'APPROVED');
    expect(sendPortalAccessApprovedEmail).toHaveBeenLastCalledWith(expect.objectContaining({ portal_url: crm }));
  });
});

it('an approval for a console that no longer exists carries no link', async () => {
  await portalAccessService.applyDecision({ target_id: 'ghost', subject_email: user.email }, 'APPROVED');
  expect(sendPortalAccessApprovedEmail).toHaveBeenLastCalledWith(expect.objectContaining({ portal_name: 'ghost', portal_url: '' }));
});
