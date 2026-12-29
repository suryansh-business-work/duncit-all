/**
 * An admin suspending or restoring an account tells that person once, on the
 * change, and a save that leaves the status alone tells nobody.
 */
import * as notify from '@services/notify/notify.service';
import { userService } from '../../user.service';
import { UserModel } from '../../user.model';

const told: { event: string; email?: string }[] = [];

beforeEach(() => {
  told.length = 0;
  jest.spyOn(notify, 'notifyLater').mockImplementation(async (input) => {
    told.push({ event: input.event, email: input.email });
  });
});

afterEach(() => jest.restoreAllMocks());

it('announces a suspension and a reactivation, and nothing when the status is unchanged', async () => {
  const user = await UserModel.create({
    auth: { email: 'status@duncit.com' },
    profile: { first_name: 'Asha' },
    metadata: { status: 'ACTIVE' },
  });
  const id = String(user._id);

  await userService.update(id, { status: 'SUSPENDED' } as never);
  await userService.update(id, { status: 'SUSPENDED' } as never);
  await userService.update(id, { state: 'Maharashtra' } as never);
  await userService.update(id, { status: 'ACTIVE' } as never);

  expect(told).toEqual([
    { event: 'USER_ACCOUNT_SUSPENDED', email: 'status@duncit.com' },
    { event: 'USER_ACCOUNT_REACTIVATED', email: 'status@duncit.com' },
  ]);
});
