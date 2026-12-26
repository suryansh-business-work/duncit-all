import { describe, expect, it } from 'vitest';
import { createDuncitTheme } from '@duncit/theme';
import { defaultConfig, exitsFor, freeId, liveStates, optionsOf, takenEdges, toCanvasEdge, toCanvasNode, toGraphInput, type StepData } from '../../../src/canvas/graph';
import { borderColor, cardFill, edgeColor, exitLabel, isOptional, liveColor } from '../../../src/canvas/look';
import { summaryLines } from '../../../src/canvas/summary';
import { asText } from '../../../src/canvas/text';
import { argLines } from '../../../src/pages/builder/step/ArgsField';
import { catalog, EDGES, NODES, step, STEPS } from '../../mocks/fixtures';

const kindOf = (name: string) => catalog.kinds.find((one) => one.kind === name);

describe('between the API and the canvas', () => {
  it('a drawing comes back as it was stored', () => {
    const nodes = NODES.map(toCanvasNode);
    const edges = EDGES.map(toCanvasEdge);
    const input = toGraphInput([{ ...nodes[1], position: { x: 340.4, y: 9.6 } }], edges.slice(0, 1));
    expect(input.nodes).toEqual([{ id: 'plan', kind: 'ai_compose', title: 'Write the plan', notes: '', config_json: '{"prompt":"Plan 7 posts","format":"TEXT"}', x: 340, y: 10 }]);
    expect(input.edges).toEqual([{ source: 'start', source_handle: 'next', target: 'plan' }]);
    expect(toGraphInput([], [{ id: 'e', source: 'a', target: 'b' }]).edges[0].source_handle).toBe('next');
  });

  it('a step leaves by the exits its settings give it', () => {
    expect(exitsFor('condition', {}, kindOf('condition'))).toEqual(['yes', 'no']);
    expect(exitsFor('ai_decision', { options: [{ key: 'go' }, { key: '' }] }, kindOf('ai_decision'))).toEqual(['go']);
    expect(exitsFor('switch', { options: [{ key: 'a' }] }, undefined)).toEqual(['a', 'other']);
    expect(exitsFor('assert', { on_fail: 'stop' }, kindOf('assert'))).toEqual(['pass']);
    expect(exitsFor('assert', {}, kindOf('assert'))).toEqual(['pass', 'fail']);
    expect(exitsFor('tool', { on_error: 'branch', on_empty: 'branch' }, kindOf('tool'))).toEqual(['next', 'empty', 'error']);
    expect(exitsFor('condition', { on_error: 'branch' }, kindOf('condition'))).toEqual(['yes', 'no']);
    expect(exitsFor('unknown', {}, undefined)).toEqual(['next']);
  });

  it('a new step starts with the server’s own values', () => {
    expect(defaultConfig(kindOf('tool')!)).toEqual({ args: {}, on_error: 'stop', on_empty: 'continue', retries: 0, retry_wait_seconds: 10 });
    expect(optionsOf([{ key: 'a', label: 'A', when: 'x' }, null, 'b'])).toEqual([{ key: 'a', label: 'A', when: 'x' }]);
    expect(optionsOf('none')).toEqual([]);
  });

  it('an id is never given twice', () => {
    expect(freeId([], 'tool')).toBe('tool');
    expect(freeId(['tool', 'tool_2'], 'tool')).toBe('tool_3');
  });
});

describe('a run on the canvas', () => {
  it('says what each step does, trouble first', () => {
    const states = liveStates([
      ...STEPS,
      step({ id: 'l1', key: 'each[0]/save', node_id: 'save', status: 'FAILED', error_message: 'Refused', duration_ms: 100, no_output: true }),
      step({ id: 'l2', key: 'each[1]/save', node_id: 'save', status: 'SUCCEEDED', duration_ms: 300 }),
      step({ id: 'agent-1', node_id: 'plan', parent_key: 'plan', status: 'FAILED' }),
    ]);
    expect(states.get('plan')).toMatchObject({ status: 'SUCCEEDED', times: 1, ms: 4000 });
    expect(states.get('save')).toEqual({ status: 'FAILED', times: 2, ms: 400, noOutput: false, message: 'Refused' });
  });

  it('marks the arrows it went along', () => {
    const edges = [...EDGES.map(toCanvasEdge), { id: 'loop', source: 'plan', sourceHandle: 'each', target: 'pick' }, { id: 'plain', source: 'start', target: 'plan' }];
    expect([...takenEdges(edges, STEPS)].sort()).toEqual(['loop', 'plain', 'plan:next:pick', 'start:next:plan']);
  });
});

describe('what a card says', () => {
  it('shows at most three short lines from its settings', () => {
    expect(summaryLines({ kind: 'tool', config: { tool: 'marketing_create_social_post' } })).toEqual(['marketing_create_social_post']);
    expect(summaryLines({ kind: 'ai_compose', config: { prompt: 'x'.repeat(80) } })[0]).toHaveLength(61);
    expect(summaryLines({ kind: 'switch', config: { options: [{ key: 'a', label: 'One' }, { key: 'b' }, { key: 'c' }, { key: 'd' }] } })).toEqual(['One', 'b', 'c']);
    expect(summaryLines({ kind: 'condition', config: { rules: [{ left: '{{n}}', operator: 'equals', right: 3 }] } })).toEqual(['{{n}} equals 3']);
    expect(summaryLines({ kind: 'condition', config: {} })).toEqual([]);
    expect(summaryLines({ kind: 'delay', config: { mode: 'FOR', amount: 2, unit: 'HOURS' } })).toEqual(['2 hours']);
    expect(summaryLines({ kind: 'delay', config: { mode: 'UNTIL', until: 'tomorrow' } })).toEqual(['tomorrow']);
    expect(summaryLines({ kind: 'merge', config: {} })).toEqual([]);
    expect(summaryLines({ kind: 'start', config: {} })).toEqual([]);
    expect(summaryLines({ kind: 'start', config: { starts_on: 'HAND' } })).toEqual([]);
    expect(summaryLines({ kind: 'start', config: { starts_on: 'WHATSAPP_MESSAGE' } })).toEqual(['whatsapp message']);
    expect(summaryLines({ kind: 'whatsapp_send', config: { content: 'POLL', text: 'Coming on Sunday?' } })).toEqual(['POLL', 'Coming on Sunday?']);
  });

  it('writes any value as a text', () => {
    expect([asText(null), asText(undefined), asText(3), asText({ a: 1 }), asText(false)]).toEqual(['', '', '3', '{"a":1}', 'false']);
  });

  it('names an exit by its option, by its copy, or by itself', () => {
    const t = (key: string) => `t:${key}`;
    expect(exitLabel('go', { options: [{ key: 'go', label: 'Go on' }] }, t)).toBe('Go on');
    expect(exitLabel('go', { options: [{ key: 'go' }] }, t)).toBe('go');
    expect(exitLabel('yes', {}, t)).toBe('t:workflows.exit.yes');
    expect(exitLabel('custom', {}, t)).toBe('custom');
  });
});

describe.each(['light', 'dark'] as const)('the colours in %s', (mode) => {
  const theme = createDuncitTheme(mode);
  const data: StepData = { kind: 'tool', title: '', notes: '', config: {}, exits: [], issues: [], stats: null, live: null };

  it('say selected, running, broken, in that order', () => {
    const live = { status: 'RUNNING' as const, times: 1, ms: 0, noOutput: false, message: '' };
    expect(borderColor(theme, data, true)).toBe(theme.palette.primary.main);
    expect(borderColor(theme, { ...data, live }, false)).toBe(theme.palette.info.main);
    expect(borderColor(theme, { ...data, issues: [{ node_id: 'a', field: '', level: 'ERROR', message: 'x' }] }, false)).toBe(theme.palette.error.main);
    expect(borderColor(theme, data, false)).toContain('rgba');
    expect(liveColor(theme, { ...live, status: 'NOT_RUN' })).toBeNull();
  });

  it('fill a card from the theme’s own paper', () => {
    expect(cardFill(theme, '#123456')).toContain(theme.palette.background.paper);
    expect(edgeColor(theme, 'error')).toBe(theme.palette.error.main);
    expect(edgeColor(theme, 'next')).toBe(theme.palette.text.secondary);
    expect(edgeColor(theme, 'go')).toBe(theme.palette.secondary.main);
    expect([isOptional('empty'), isOptional('next')]).toEqual([true, false]);
  });
});

describe('what a tool takes', () => {
  it('is one line each, with an input object’s own fields and without the call’s own words', () => {
    const lines = argLines({
      properties: {
        id: { type: 'string', description: 'The post' },
        input: { type: 'object', required: ['title'], properties: { title: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } }, days: { type: 'array' } } },
        mode: { enum: ['A', 'B'] },
        any: {},
        mcp_reason: { type: 'string' },
      },
      required: ['id'],
    });
    expect(lines).toEqual(['id *: string (The post)', 'input.title *: string', 'input.tags: string[]', 'input.days: []', 'mode: A | B', 'any: ']);
    expect(argLines({})).toEqual([]);
  });
});
