import { FinanceSettingsModel } from '@modules/finance/finance/finance.model';
import { settingsService } from '@modules/platform/settings/settings.service';
import { refundHoldReleaseAt } from '../../pod.refundHold';

/** How long a cancelled pod's refunds may be held back. */
const DAY = 24 * 60 * 60_000;
const startingIn = (days: number) => ({ pod_date_time: new Date(Date.now() + days * DAY) });
const daysAway = (at: Date | null) => at && Math.round((at.getTime() - Date.now()) / DAY);

beforeEach(async () => {
  await settingsService.updateAppSettings({ pod_cancel_refund_hold: true });
  await FinanceSettingsModel.create({ singleton_key: 'finance', refund_processing_days: 7 });
});

it('holds until the pod starts while that is inside the refund window', async () => {
  const pod = startingIn(3);
  expect(await refundHoldReleaseAt(pod)).toEqual(pod.pod_date_time);
});

it('never holds past the refund window, however far away the pod is', async () => {
  expect(daysAway(await refundHoldReleaseAt(startingIn(40)))).toBe(7);
  await FinanceSettingsModel.updateOne({ singleton_key: 'finance' }, { $set: { refund_processing_days: 2 } });
  expect(daysAway(await refundHoldReleaseAt(startingIn(40)))).toBe(2);
});

it('does not hold for a pod that has started, one with no start, or with the setting off', async () => {
  expect(await refundHoldReleaseAt(startingIn(-1))).toBeNull();
  expect(await refundHoldReleaseAt({ pod_date_time: null })).toBeNull();
  await settingsService.updateAppSettings({ pod_cancel_refund_hold: false });
  expect(await refundHoldReleaseAt(startingIn(3))).toBeNull();
});
