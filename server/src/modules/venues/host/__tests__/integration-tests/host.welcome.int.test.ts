/**
 * The welcome a host gets on approval: once, on the change, and never again
 * when an approved host is only edited.
 */
import { useReplicaSet } from '@test/replica-set';
import * as notify from '@services/notify/notify.service';
import { UserModel } from '@modules/access/user/user.model';
import { HostModel } from '../../host.model';
import { hostService } from '../../host.service';

useReplicaSet();

afterEach(() => jest.restoreAllMocks());

it('goes out on the transition only', async () => {
  const sent = jest.spyOn(notify, 'notifyLater').mockResolvedValue(undefined);
  const user = await UserModel.create({ auth: { email: 'welcome@duncit.com' }, profile: { first_name: 'Asha' } });
  const host = await HostModel.create({ user_id: user._id, full_name: 'Asha', email: 'welcome@duncit.com', status: 'SUBMITTED' });

  await hostService.approve(String(host._id));
  await hostService.approve(String(host._id), 'notes added later');

  expect(sent).toHaveBeenCalledTimes(1);
  expect(sent).toHaveBeenCalledWith(
    expect.objectContaining({ event: 'HOST_ONBOARDING_APPROVED', email: 'welcome@duncit.com', name: 'Asha' })
  );
});
