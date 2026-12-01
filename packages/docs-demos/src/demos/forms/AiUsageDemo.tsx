import { useState } from 'react';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { AiLimitHost, AiUsageSection } from '@duncit/forms';
import { raiseAiLimit, type AiUsageRequest, type MyAiUsageView } from '@duncit/utils';
import { defineDemo } from '../../types';
import { aiLimitsT, demoDay } from '../utils/ai-limits';

export interface AiUsageDemoMock {
  used_usd: number;
  limit_usd: number;
  /** What the stand-in server answers a request with. */
  answer: 'SENT' | 'FAILURE';
}

const failed = () => aiLimitsT('aiLimits.request.failed');
const RESETS_AT = '2027-01-01T00:00:00.000Z';

/** The page section and the one dialog, over a stand-in server. */
function AiUsageDemo({ mock }: Readonly<{ mock: AiUsageDemoMock }>) {
  const [waiting, setWaiting] = useState<AiUsageRequest | null>(null);
  const reached = mock.used_usd >= mock.limit_usd;
  const percent = Math.round((mock.used_usd / Math.max(mock.limit_usd, 0.01)) * 100);
  const healthy = percent >= 80 ? 'NEAR' : 'OK';
  const usage: MyAiUsageView = {
    enabled: true, period: 'MONTH', resets_at: RESETS_AT, limit_usd: mock.limit_usd, limit_tokens: null, bonus_usd: 0, used_usd: mock.used_usd, used_tokens: 812_000, calls: 64,
    percent, state: reached ? 'REACHED' : healthy, can_use: !reached, stopped_by: reached ? 'USER' : null, stopped_name: '',
    by_feature: [{ key: 'ask', name: 'Ask Duncit', calls: 40, total_tokens: 600_000, cost_usd: mock.used_usd * 0.8 }],
    by_app: [{ key: 'mweb', name: 'mWeb', calls: 64, total_tokens: 812_000, cost_usd: mock.used_usd }],
    by_device: [], subscription_calls: 12, pending_request: waiting, requests: waiting ? [waiting] : [],
  };
  const send = async (input: { amount_usd: number; reason: string }) => {
    if (mock.answer === 'FAILURE') throw new Error('refused');
    setWaiting({ id: 'demo', requested_usd: input.amount_usd, reason: input.reason, status: 'PENDING', granted_usd: null, decision_note: '', created_at: RESETS_AT });
  };
  const refuse = () => raiseAiLimit({ scope: 'USER', reason: 'USD', limit_usd: mock.limit_usd, limit_tokens: null, used_usd: mock.used_usd, used_tokens: 0, resets_at: RESETS_AT, message: '' });
  return (
    <Stack spacing={2}>
      <DuncitButton variant="outlined" onClick={refuse}>
        {aiLimitsT('aiLimits.dialog.title')}
      </DuncitButton>
      <AiUsageSection t={aiLimitsT} usage={usage} loading={false} onRetry={refuse} formatDateTime={demoDay} onSubmit={send} errorText={failed} />
      <AiLimitHost t={aiLimitsT} formatDateTime={demoDay} onSubmit={send} errorText={failed} />
    </Stack>
  );
}

export const aiUsageDemo = defineDemo<AiUsageDemoMock>({
  id: 'ai-usage',
  title: 'A person’s AI usage, and the dialog when it runs out',
  note:
    'Press the button: that is what any AI call a limit stopped looks like, on mWeb and in every portal. Set used_usd to 5 and the page says AI is stopped. Request more: the page shows it waiting and the button is gone. Set answer to FAILURE for the refusal in the form.',
  mock: { used_usd: 4.2, limit_usd: 5, answer: 'SENT' },
  render: (mock) => <AiUsageDemo mock={mock} />,
});
