/**
 * Analytics › Costing › OpenAI against a real database: a voice call records no
 * tokens, so whatever the rate card says its cost is unknown — it is counted as
 * unpriced, never as free.
 */
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { openaiCostAnalytics } from '../../entity/openaiCosts.analytics';
import { resolveWindow } from '../../entity/window';
import type { EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const window = resolveWindow(30, NOW);
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);

const call = (task: string, daysAgo: number, over: Record<string, unknown> = {}) => ({
  task,
  task_label: task,
  module: 'Ask Duncit',
  model: 'gpt-4o-mini',
  status: 'SUCCESS',
  prompt_tokens: 800,
  completion_tokens: 200,
  total_tokens: 1000,
  cost_usd: 0.25,
  priced: true,
  duration_ms: 500,
  created_at: ago(daysAgo),
  ...over,
});
const VOICE = { model: 'gpt-4o-mini-tts', prompt_tokens: 0, completion_tokens: 0, total_tokens: 0, cost_usd: 0 };

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((k) => k.key === key);

describe('openaiCostAnalytics', () => {
  it('counts answered calls whose cost is not known, voice on a priced model included', async () => {
    await OpenAiUsageLogModel.collection.insertMany([
      call('ask_duncit.chat', 1),
      call('ask_duncit.speak', 2, VOICE),
      call('ask_duncit.transcribe', 2, { ...VOICE, priced: false }),
      call('intel.chat', 3, { priced: false, cost_usd: 0 }),
      // An old row with no token counts, and calls that never came back with an answer.
      call('ask_duncit.speak', 3, { ...VOICE, total_tokens: null }),
      call('ask_duncit.speak', 3, { ...VOICE, status: 'FAILED' }),
      call('ask_duncit.speak', 3, { ...VOICE, status: 'SKIPPED', priced: false }),
      call('ask_duncit.speak', 40, VOICE),
      call('ask_duncit.chat', 40),
    ]);
    const page = await openaiCostAnalytics(window);

    expect(kpi(page, 'oai_cost_unpriced')).toMatchObject({ value: 4, previous: 1, higher_is_better: false });
    expect(kpi(page, 'oai_cost_spend')).toMatchObject({ value: 0.25, previous: 0.25, format: 'USD' });
    expect(kpi(page, 'oai_cost_requests')).toMatchObject({ value: 7, previous: 2 });
    // The two chats' tokens: voice adds none.
    expect(kpi(page, 'oai_cost_tokens')).toMatchObject({ value: 2000, previous: 1000 });
  });

  it('reads zero with no calls', async () => {
    const page = await openaiCostAnalytics(window);

    expect(page.kpis.every((k) => k.value === 0 && k.previous === 0)).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
