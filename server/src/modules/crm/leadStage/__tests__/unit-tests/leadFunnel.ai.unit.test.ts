/**
 * The funnel's AI: the model sees the funnel's numbers only, its answer is kept
 * only where it names real stages, and a suggested stage list must pass the
 * same rules as a save — or the answer is refused. Nothing is ever saved.
 */
jest.mock('@modules/ai/prompt/prompt.service', () => ({ resolvePrompt: jest.fn() }));
jest.mock('@services/openai/openai.client', () => ({ openaiChat: jest.fn() }));
jest.mock('../../leadFunnel.service', () => ({ leadFunnelService: { funnel: jest.fn() } }));
jest.mock('../../leadStage.service', () => {
  const { GraphQLError } = jest.requireActual('graphql');
  return {
    leadStageService: {
      list: jest.fn(),
      leadCounts: jest.fn(),
      stageError: (message: string, code: string, extra: object) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', reason: code, ...extra } }),
    },
  };
});

import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { openaiChat } from '@services/openai/openai.client';
import { leadFunnelService, type FunnelReport } from '../../leadFunnel.service';
import { leadStageService } from '../../leadStage.service';
import { funnelContext, leadFunnelAi, parseInsight, parseSuggestion, scopeLine } from '../../leadFunnel.ai';
import { STAGE_LIMITS } from '../../leadStage.rules';

const chat = openaiChat as jest.Mock;
const prompt = resolvePrompt as jest.Mock;
const funnel = leadFunnelService.funnel as jest.Mock;
const stages = leadStageService as unknown as { list: jest.Mock; leadCounts: jest.Mock };

const NOW = new Date('2026-12-05T06:30:00Z');
const stageRow = (name: string, outcome = 'OPEN') => ({
  id: name, name, tone: 'PRIMARY', phase: 'SALES', outcome, probability: 30, target_days: 7,
  current: 2, reached: 5, conversion_from_previous: 0.5, conversion_from_top: 0.5, drop_off: 1, lost_here: 1, stale: 1, avg_days_in_stage: 2.5, samples: 3,
});
const report = (over: Partial<FunnelReport> = {}): FunnelReport => ({
  entity_type: 'HOST_LEAD',
  stages: [stageRow('New'), stageRow('Talking'), stageRow('Won', 'WON')],
  lost: [{ name: 'Lost', tone: 'ERROR', count: 2 }],
  totals: { leads: 10, open: 6, won: 2, lost: 2, unstaged: 0, stale: 1, win_rate: 0.5, conversion_rate: 0.2, expected_wins: 1.8, avg_days_to_win: 9, win_samples: 2 },
  bottleneck: 'Talking',
  by_type: [{ entity_type: 'HOST_LEAD', leads: 10, open: 6, won: 2, lost: 2, conversion_rate: 0.2, truncated: false }],
  truncated: false,
  generated_at: NOW.toISOString(),
  ...over,
});
const answer = (content: unknown) => chat.mockResolvedValueOnce({ ok: true, content: typeof content === 'string' ? content : JSON.stringify(content) });
const VALID_STAGES = [
  { name: 'New', tone: 'INFO', phase: 'MARKETING', outcome: 'OPEN', probability: 10.4, target_days: 2.6, description: 'Just in', exit_criteria: 'Called' },
  { name: 'Site visit', tone: 'ACCENT', phase: 'SALES', outcome: 'OPEN', probability: 50 },
  { name: 'Won', tone: 'SUCCESS', phase: 'SALES', outcome: 'WON' },
];

beforeEach(() => {
  prompt.mockResolvedValue({ content: 'system prompt', model: 'gpt-test' });
});

describe('funnelContext', () => {
  it('hands the model the funnel’s numbers and stage names, and nothing about any lead', () => {
    const context = JSON.parse(funnelContext(report()));
    expect(context.stages[1]).toEqual({
      name: 'Talking', phase: 'SALES', outcome: 'OPEN', in_stage_now: 2, reached: 5, conversion_from_previous: 0.5, drop_off: 1,
      lost_from_here: 1, stale: 1, target_days: 7, avg_days_in_stage: 2.5, win_chance: 30,
    });
    expect(context.computed_bottleneck).toBe('Talking');
    expect(context.by_type).toBeUndefined();
    expect(Object.keys(context)).toEqual(['stages', 'lost', 'totals', 'computed_bottleneck']);
  });

  it('adds the per-type summary when the funnel folds every type together', () => {
    expect(JSON.parse(funnelContext(report({ entity_type: null }))).by_type).toHaveLength(1);
  });
});

describe('scopeLine', () => {
  it('says which leads the funnel covers', () => {
    expect(scopeLine({})).toBe('All lead types');
    expect(scopeLine({ entity_type: 'VENUE_LEAD', from: '2026-11-01', lead_source: 'Instagram', city: 'Lucknow', assigned_user_id: 'u1' })).toBe(
      'Venue leads · created 2026-11-01 to today · source Instagram · city Lucknow · one assignee'
    );
    expect(scopeLine({ to: '2026-11-30' })).toBe('All lead types · created any time to 2026-11-30');
  });
});

describe('parseInsight', () => {
  it('keeps the answer, capped, with only stages that exist', () => {
    const insight = parseInsight(
      {
        summary: '  Talking loses half the leads.  ',
        bottleneck: ' Talking ',
        actions: [
          { title: 'Call Talking leads in 2 days', detail: 'They go cold.', stage: 'Talking', priority: 'HIGH' },
          { title: 'Fix a made-up stage', detail: 'x', stage: 'Imaginary', priority: 'URGENT' },
          { title: '', detail: 'no title' },
          null,
          'not an object',
          ...Array.from({ length: 6 }, (_, i) => ({ title: `Extra ${i}`, stage: 'Lost' })),
        ],
        risks: ['Lost leads pile up', '', 42, 'two', 'three', 'four'],
      },
      report(),
      NOW
    );
    expect(insight.summary).toBe('Talking loses half the leads.');
    expect(insight.bottleneck).toBe('Talking');
    expect(insight.actions).toHaveLength(5);
    expect(insight.actions[0]).toEqual({ title: 'Call Talking leads in 2 days', detail: 'They go cold.', stage: 'Talking', priority: 'HIGH' });
    expect(insight.actions[1]).toEqual({ title: 'Fix a made-up stage', detail: 'x', stage: null, priority: 'MEDIUM' });
    expect(insight.actions[2]).toMatchObject({ title: 'Extra 0', stage: 'Lost', detail: '' });
    expect(insight.risks).toEqual(['Lost leads pile up', 'two', 'three']);
    expect(insight.generated_at).toBe(NOW.toISOString());
  });

  it('falls back to the computed bottleneck when the model names none that exists', () => {
    expect(parseInsight({ summary: 'ok', bottleneck: 'Nowhere' }, report(), NOW)).toMatchObject({ bottleneck: 'Talking', actions: [], risks: [] });
    expect(parseInsight({ summary: 'ok' }, report({ bottleneck: null }), NOW).bottleneck).toBeNull();
  });

  it('caps every text so a long answer cannot flood the page', () => {
    const insight = parseInsight({ summary: 's'.repeat(900), actions: [{ title: 't'.repeat(300), detail: 'd'.repeat(900) }], risks: ['r'.repeat(400)] }, report(), NOW);
    expect([insight.summary.length, insight.actions[0].title.length, insight.actions[0].detail.length, insight.risks[0].length]).toEqual([600, 120, 600, 240]);
  });

  it('refuses an answer with no summary', () => {
    expect(() => parseInsight({ summary: '   ' }, report(), NOW)).toThrow('OpenAI did not return valid JSON');
    expect(() => parseInsight({ actions: [] }, report(), NOW)).toThrow('OpenAI did not return valid JSON');
  });
});

describe('parseSuggestion', () => {
  it('keeps a list that passes the save rules, matching current stages by name', () => {
    const suggestion = parseSuggestion({ stages: VALID_STAGES, reason: ' Adds a site visit. ' }, [{ id: 's-new', name: 'new' }, { id: 's-won', name: 'Won' }]);
    expect(suggestion.reason).toBe('Adds a site visit.');
    expect(suggestion.stages.map((s) => [s.id, s.name, s.probability, s.target_days])).toEqual([
      ['s-new', 'New', 10, 3],
      [null, 'Site visit', 50, null],
      ['s-won', 'Won', 100, null],
    ]);
    expect(suggestion.stages[0]).toMatchObject({ description: 'Just in', exit_criteria: 'Called', phase: 'MARKETING' });
  });

  it('refuses a list that breaks a save rule, so nothing invalid reaches the editor', () => {
    expect(() => parseSuggestion({ stages: VALID_STAGES.slice(0, 2) }, [])).toThrow('OpenAI did not return valid JSON');
    expect(() => parseSuggestion({ stages: [...VALID_STAGES, { ...VALID_STAGES[1] }] }, [])).toThrow('OpenAI did not return valid JSON');
    expect(() => parseSuggestion({ stages: [{ ...VALID_STAGES[0], name: 'n'.repeat(STAGE_LIMITS.name + 1) }, VALID_STAGES[2]] }, [])).toThrow('OpenAI did not return valid JSON');
    expect(() => parseSuggestion({ stages: 'not a list' }, [])).toThrow('OpenAI did not return valid JSON');
    expect(() => parseSuggestion({ stages: [null, VALID_STAGES[2]] }, [])).toThrow('OpenAI did not return valid JSON');
  });

  it('answers an empty reason when the model gives none', () => {
    expect(parseSuggestion({ stages: VALID_STAGES }, []).reason).toBe('');
  });
});

describe('leadFunnelAi.insights', () => {
  it('asks the funnel prompt with the scope and numbers, and returns the checked answer', async () => {
    funnel.mockResolvedValueOnce(report());
    answer({ summary: 'Talking is slow.', actions: [{ title: 'Follow up', priority: 'LOW' }] });
    const insight = await leadFunnelAi.insights({ entity_type: 'HOST_LEAD', city: 'Pune' }, NOW);
    expect(insight).toMatchObject({ summary: 'Talking is slow.', bottleneck: 'Talking', actions: [{ title: 'Follow up', priority: 'LOW', stage: null }] });
    expect(funnel).toHaveBeenCalledWith({ entity_type: 'HOST_LEAD', city: 'Pune' }, NOW);
    const [key, vars] = prompt.mock.calls[0];
    expect(key).toBe('crm.lead_funnel.insights');
    expect(vars.scope).toBe('Host leads · city Pune');
    expect(vars.funnel).toBe(funnelContext(report()));
    expect(vars.now).toMatch(/^Saturday, 2026-12-05T/);
    expect(chat).toHaveBeenCalledWith(expect.objectContaining({ task: 'crm.lead_funnel_insights', detail: 'HOST_LEAD funnel', model: 'gpt-test', json: true }));
  });

  it('names an all-types funnel in the usage log', async () => {
    funnel.mockResolvedValueOnce(report({ entity_type: null }));
    answer({ summary: 'ok' });
    await leadFunnelAi.insights({});
    expect(chat).toHaveBeenLastCalledWith(expect.objectContaining({ detail: 'ALL funnel' }));
  });

  it('raises the AI’s own error when the model call fails', async () => {
    funnel.mockResolvedValueOnce(report());
    chat.mockResolvedValueOnce({ ok: false, code: 'DISABLED' });
    await expect(leadFunnelAi.insights({}, NOW)).rejects.toMatchObject({ extensions: { code: 'AI_FEATURE_DISABLED' } });
  });

  it.each([
    ['text that is not JSON', 'not json'],
    ['a JSON list', '[1,2]'],
    ['JSON null', 'null'],
    ['an empty answer', ''],
  ])('refuses %s', async (_label, content) => {
    funnel.mockResolvedValueOnce(report());
    answer(content);
    await expect(leadFunnelAi.insights({}, NOW)).rejects.toMatchObject({ extensions: { code: 'AI_INVALID_JSON' } });
  });
});

describe('leadFunnelAi.suggestStages', () => {
  beforeEach(() => {
    stages.list.mockResolvedValue([{ id: 's1', name: 'New', outcome: 'OPEN' }, { id: 's2', name: 'Won', outcome: 'WON' }]);
    stages.leadCounts.mockResolvedValue(new Map([['New', 4]]));
  });

  it('tells the model the current stages with their leads, the goal and the limits', async () => {
    answer({ stages: VALID_STAGES, reason: 'Visits close deals.' });
    const result = await leadFunnelAi.suggestStages('VENUE_LEAD', '  add a site visit  ');
    expect(result.stages.map((s) => s.id)).toEqual(['s1', null, 's2']);
    const [key, vars] = prompt.mock.calls[0];
    expect(key).toBe('crm.lead_stages.suggest');
    expect(vars).toMatchObject({ lead_kind: 'Venue leads', current: '1. New (OPEN, 4 leads)\n2. Won (WON, 0 leads)', goal: 'add a site visit' });
    expect(vars.limits).toContain(`${STAGE_LIMITS.minStages} to ${STAGE_LIMITS.maxStages} stages`);
    expect(chat).toHaveBeenCalledWith(expect.objectContaining({ task: 'crm.lead_stages_suggest', detail: 'VENUE_LEAD stages' }));
  });

  it('says no goal was given when there is none', async () => {
    answer({ stages: VALID_STAGES });
    await leadFunnelAi.suggestStages('HOST_LEAD', null);
    expect(prompt.mock.calls[0][1].goal).toBe('(none given)');
  });

  it('refuses a goal longer than allowed before asking the model', async () => {
    await expect(leadFunnelAi.suggestStages('HOST_LEAD', 'g'.repeat(STAGE_LIMITS.goal + 1))).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', reason: 'GOAL_TOO_LONG', field: 'goal' },
    });
    expect(chat).not.toHaveBeenCalled();
  });

  it('accepts a goal exactly as long as allowed', async () => {
    answer({ stages: VALID_STAGES });
    await expect(leadFunnelAi.suggestStages('HOST_LEAD', 'g'.repeat(STAGE_LIMITS.goal))).resolves.toHaveProperty('stages');
  });
});
