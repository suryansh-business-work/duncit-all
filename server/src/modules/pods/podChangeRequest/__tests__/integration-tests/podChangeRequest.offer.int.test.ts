/**
 * The offer an admin sends to one partner: the message and the inbox row go to
 * that person, and a pod with no venue or club still sends no blank value.
 */
import { Types } from 'mongoose';
import * as notify from '@services/notify/notify.service';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { UserModel } from '@modules/access/user/user.model';
import { notifyChangeOffer } from '../../podChangeRequest.notify';

const request = { _id: new Types.ObjectId(), role: 'HOST', change_request_no: 'CR-7' } as never;
const pod = { pod_title: 'Sunday Run', pod_date_time: new Date('2027-01-03T10:00:00.000Z') };

let sent: jest.SpyInstance;
let inbox: jest.SpyInstance;

beforeEach(() => {
  sent = jest.spyOn(notify, 'notifyLater').mockResolvedValue(undefined);
  inbox = jest.spyOn(notificationService, 'create').mockResolvedValue({} as never);
});

afterEach(() => jest.restoreAllMocks());

it('offers the pod to the picked partner, with the pod itself standing in for a missing venue', async () => {
  const candidate = await UserModel.create({ auth: { email: 'host@duncit.com' }, profile: { first_name: 'Meera' } });

  await notifyChangeOffer(request, pod, String(candidate._id), null);

  expect(sent).toHaveBeenCalledTimes(1);
  const [input] = sent.mock.calls[0];
  expect(input).toMatchObject({ event: 'HOST_CHANGE_REQUEST_OFFER', entityId: String((request as { _id: unknown })._id) });
  expect(input.params[1]).toBe('Sunday Run');
  expect(input.params[4]).toBe('Sunday Run');
  expect(input.vars.change_request_no).toBe('CR-7');
  expect(inbox).toHaveBeenCalledWith(expect.objectContaining({ target_user_ids: [String(candidate._id)] }));
});

it('tells nobody when the picked account is gone', async () => {
  await notifyChangeOffer(request, pod, String(new Types.ObjectId()), null);
  expect(sent).not.toHaveBeenCalled();
  expect(inbox).not.toHaveBeenCalled();
});
