/**
 * The "this policy changed" notice: every account that accepted it, once, with
 * a refused mailbox logged and the rest still sent.
 */
jest.mock('@services/email/email.service', () => ({ sendPolicyUpdatedEmail: jest.fn() }));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn(async () => ({ websiteUrl: 'https://site.test/' })) }));

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { PolicyAcceptanceModel } from '@modules/content/policyAcceptance/policyAcceptance.model';
import { sendPolicyUpdatedEmail } from '@services/email/email.service';
import { policyNotifyService } from '../../policy.notify';

const mailed = sendPolicyUpdatedEmail as jest.Mock;
const policyId = new Types.ObjectId();
const policy = {
  _id: policyId,
  slug: 'terms',
  title: 'Terms',
  updated_at: new Date('2026-12-29T10:00:00.000Z'),
} as never;

const accepted = async (email: string) => {
  const { insertedId } = await UserModel.collection.insertOne({
    auth: { email },
    profile: { first_name: 'Asha', last_name: 'Rao' },
    metadata: { deleted_at: null },
  });
  await PolicyAcceptanceModel.collection.insertOne({ user_id: insertedId, policy_id: policyId });
};

beforeEach(() => mailed.mockReset().mockResolvedValue(undefined));

it('mails nobody when nobody accepted it', async () => {
  await expect(policyNotifyService.notifyAccepted(policy, 'x')).resolves.toBe(0);
  expect(mailed).not.toHaveBeenCalled();
});

it('mails each acceptor the public page and logs the one that refuses', async () => {
  await accepted('a@x.test');
  await accepted('b@x.test');
  const refused = new Error('mailbox refused');
  mailed.mockRejectedValueOnce(refused);
  const errorSpy = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);

  await expect(policyNotifyService.notifyAccepted(policy, '')).resolves.toBe(2);

  expect(mailed).toHaveBeenCalledTimes(2);
  expect(mailed.mock.calls[0][0]).toMatchObject({
    name: 'Asha Rao',
    policy_title: 'Terms',
    summary: '—',
    policy_url: 'https://site.test/policy/terms',
    updated_at: '2026-12-29T10:00:00.000Z',
  });
  expect(errorSpy).toHaveBeenCalledTimes(1);
  expect(errorSpy).toHaveBeenCalledWith('policy.notify', 'notifyAccepted', {
    error: refused,
    msg: 'policy update notice failed',
    policyId: String(policyId),
  });
  errorSpy.mockRestore();
});
