import type { AiLimitNotice } from '@duncit/utils';

import { raiseAiLimit, useAiLimitStore } from '@/stores/ai-limit.store';

const notice = { scope: 'USER', reason: 'USD', limit_usd: 5 } as AiLimitNotice;

beforeEach(() => useAiLimitStore.setState({ notice: null }));

describe('the AI limit store', () => {
  it('opens on the first refusal and keeps it while it is open', () => {
    raiseAiLimit(null);
    expect(useAiLimitStore.getState().notice).toBeNull();
    raiseAiLimit(notice);
    raiseAiLimit({ ...notice, reason: 'BLOCKED' });
    expect(useAiLimitStore.getState().notice).toBe(notice);
  });

  it('closes, and opens again on the next refusal', () => {
    raiseAiLimit(notice);
    useAiLimitStore.getState().close();
    expect(useAiLimitStore.getState().notice).toBeNull();
    raiseAiLimit(notice);
    expect(useAiLimitStore.getState().notice).toBe(notice);
  });
});
