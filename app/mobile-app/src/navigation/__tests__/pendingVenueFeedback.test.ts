import {
  consumePendingVenueFeedback,
  rememberPendingVenueFeedback,
} from '@/navigation/pendingVenueFeedback';

describe('pendingVenueFeedback (a review link’s feedback, after sign-in)', () => {
  afterEach(() => {
    consumePendingVenueFeedback();
  });

  it('has nothing parked by default', () => {
    expect(consumePendingVenueFeedback()).toBeNull();
  });

  it('replays the parked venue exactly once, the latest one winning', () => {
    rememberPendingVenueFeedback('v1');
    rememberPendingVenueFeedback('v2');
    expect(consumePendingVenueFeedback()).toBe('v2');
    expect(consumePendingVenueFeedback()).toBeNull();
  });
});
