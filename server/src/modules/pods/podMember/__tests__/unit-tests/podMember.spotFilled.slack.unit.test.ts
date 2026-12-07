/**
 * markSpotFilled → Finance Slack alert. What matters: only the IN_PROCESS →
 * SPOT_FILLED transition tells Finance a backout refund is now due (with the
 * request and the pod's title); a re-run of the fill sweep on a request that is
 * already SPOT_FILLED announces nothing again.
 */
const announceBackoutRefundDue = jest.fn();
jest.mock('@modules/finance/finance/finance.slack', () => ({
  announceBackoutRefundDue: (r: unknown, title: unknown) => announceBackoutRefundDue(r, title),
}));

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
  replacement_user_id: null as unknown,
  save: jest.fn().mockResolvedValue(undefined),
});

beforeEach(() => {
  jest.clearAllMocks();
  // The member row is already gone, so no member notice is sent here.
  jest.spyOn(PodMemberModel, 'findById').mockResolvedValue(null as never);
});
afterEach(() => jest.restoreAllMocks());

describe('markSpotFilled Slack alert', () => {
  it('announces the refund due on the IN_PROCESS → SPOT_FILLED transition', async () => {
    const req = request('IN_PROCESS');
    await markSpotFilled({ title: 'Sunset Yoga' }, req as never, REPLACEMENT);
    expect(req.status).toBe('SPOT_FILLED');
    expect(String(req.replacement_user_id)).toBe(REPLACEMENT);
    expect(req.save).toHaveBeenCalledTimes(1);
    expect(announceBackoutRefundDue).toHaveBeenCalledWith(req, 'Sunset Yoga');
  });

  it('passes no title when the pod is missing', async () => {
    const req = request('IN_PROCESS');
    await markSpotFilled(null, req as never, REPLACEMENT);
    expect(announceBackoutRefundDue).toHaveBeenCalledWith(req, undefined);
  });

  it('announces nothing for a request that was already filled', async () => {
    const req = request('SPOT_FILLED');
    await markSpotFilled({ title: 'Sunset Yoga' }, req as never, REPLACEMENT);
    expect(req.save).not.toHaveBeenCalled();
    expect(announceBackoutRefundDue).not.toHaveBeenCalled();
  });
});
