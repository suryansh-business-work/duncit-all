/**
 * markSpotFilled → Finance Slack alert. What matters: only the IN_PROCESS →
 * SPOT_FILLED transition tells Finance a backout refund is now due (with the
 * request and the pod's title); a re-run of the fill sweep on a request that is
 * already SPOT_FILLED announces nothing again.
 */
const announceBackoutRefundDue = jest.fn();
jest.mock('@utils/mongoTransaction', () => ({
  ...jest.requireActual<object>('@utils/mongoTransaction'),
  withTransaction: (fn: (session: unknown) => unknown) => fn(undefined),
}));
jest.mock('@modules/finance/finance/finance.slack', () => ({
  announceBackoutRefundDue: (r: unknown, title: unknown) => announceBackoutRefundDue(r, title),
}));

import { BackoutRequestModel } from '../../backoutRequest.model';
import { PodMemberModel } from '../../podMember.model';
import { markSpotFilled } from '../../podMember.service';

const REPLACEMENT = '64b7f0c2a1b2c3d4e5f6a7b8';

const request = (status: string) => ({
  _id: 'bo1',
  backout_no: 'BO-1',
  member_id: 'm1',
  status,
  seats: 1,
  seats_before: 1,
  attempt_no: 1,
  events: [] as unknown[],
});
const filled = { ...request('SPOT_FILLED'), _id: 'bo1' };
let claim: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  claim = jest.spyOn(BackoutRequestModel, 'findOneAndUpdate').mockResolvedValue(filled as never);
  // The member row is already gone, so no member notice is sent here.
  jest.spyOn(PodMemberModel, 'findOneAndUpdate').mockResolvedValue(null as never);
});
afterEach(() => jest.restoreAllMocks());

describe('markSpotFilled Slack alert', () => {
  it('announces the refund due on the IN_PROCESS → SPOT_FILLED transition', async () => {
    expect(await markSpotFilled({ title: 'Sunset Yoga' }, request('IN_PROCESS') as never, REPLACEMENT)).toBe(true);
    const [filter, update] = claim.mock.calls[0];
    expect(filter).toEqual({ _id: 'bo1', status: 'IN_PROCESS' });
    expect(update.$set.status).toBe('SPOT_FILLED');
    expect(String(update.$set.replacement_user_id)).toBe(REPLACEMENT);
    expect(announceBackoutRefundDue).toHaveBeenCalledWith(filled, 'Sunset Yoga');
  });

  it('passes no title when the pod is missing', async () => {
    await markSpotFilled(null, request('IN_PROCESS') as never, REPLACEMENT);
    expect(announceBackoutRefundDue).toHaveBeenCalledWith(filled, undefined);
  });

  it('announces nothing for a request that was already filled', async () => {
    claim.mockResolvedValue(null as never);
    expect(await markSpotFilled({ title: 'Sunset Yoga' }, request('SPOT_FILLED') as never, REPLACEMENT)).toBe(false);
    expect(PodMemberModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(announceBackoutRefundDue).not.toHaveBeenCalled();
  });
});
