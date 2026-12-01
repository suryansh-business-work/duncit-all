/** Single steps and the gate every Duncit tool call passes: what they answer at the edges, and what they refuse. */
jest.mock('@microservices/mcp/execute/pipeline', () => ({ runToolCall: jest.fn() }));
jest.mock('@microservices/mcp/catalog/visibility', () => ({ refusalFor: jest.fn(), REFUSAL_MESSAGES: { NO_PORTAL_ACCESS: 'Not yours.' } }));
jest.mock('../../models/workflowRun.model', () => ({ WorkflowStepModel: { updateOne: jest.fn() } }));
jest.mock('../../engine/approvalGate', () => ({ awaitChangeApproval: jest.fn(), awaitApproval: jest.fn() }));
jest.mock('../../engine/approvalRules', () => ({ isRisky: jest.fn(), needsApproval: jest.fn() }));
jest.mock('../../engine/tools', () => ({ changesData: jest.fn(), workflowRefusal: jest.fn() }));
jest.mock('../../engine/ai', () => ({ ...jest.requireActual('../../engine/ai'), askAi: jest.fn() }));
jest.mock('../../services/lessons.service', () => ({ lessonsFor: jest.fn() }));
jest.mock('../../services/decisions.service', () => ({ logDecision: jest.fn() }));
jest.mock('@modules/ai/prompt/prompt.service', () => ({ resolvePrompt: jest.fn() }));

import { refusalFor } from '@microservices/mcp/catalog/visibility';
import { runToolCall } from '@microservices/mcp/execute/pipeline';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { askAi } from '../../engine/ai';
import { awaitApproval, awaitChangeApproval } from '../../engine/approvalGate';
import { isRisky, needsApproval } from '../../engine/approvalRules';
import type { RunContext, StepContext } from '../../engine/context';
import { assertStep, delay, end, setVariable, switchStep, transform } from '../../engine/executors/logic';
import { compose, decide, fenced } from '../../engine/executors/think';
import { Suspend } from '../../engine/signals';
import { callTool, ownArgs, resolveTool } from '../../engine/toolCall';
import { changesData, workflowRefusal } from '../../engine/tools';
import { WorkflowStepModel } from '../../models/workflowRun.model';
import { logDecision } from '../../services/decisions.service';
import { lessonsFor } from '../../services/lessons.service';
import { isEmptyResult, readPath, readToken } from '../../graph/values';

const mocked = (fn: unknown) => fn as jest.Mock;
const context = (over: object = {}) =>
  ({
    run: { _id: 'r1', mode: 'LIVE' },
    runId: 'r1',
    workflow: { _id: 'w1', name: 'Daily', approval_mode: 'RISKY', trusted_steps: [] },
    settings: { always_ask_categories: [] },
    session: { catalog: { byName: new Map() }, scopes: [], settings: {} },
    values: {},
    last: { output: 'the last answer' },
    ended: null,
    ...over,
  }) as unknown as RunContext;
const step = (config: Record<string, unknown>, vars: Record<string, unknown> = {}, over: object = {}) =>
  ({ ctx: context(), node: { id: 'n1', kind: 'x', config }, key: 'n1', step: { _id: 's1', state: {}, save: jest.fn() }, vars, config, ...over }) as unknown as StepContext;

beforeEach(() => jest.resetAllMocks());

describe('a switch', () => {
  const options = [{ key: 'gold', label: 'Gold', when: 'VIP' }, { key: 'silver', label: 'Silver' }];

  it.each([
    [' vip ', 'gold'],
    ['SILVER', 'silver'],
    ['gold', 'other'],
    ['', 'other'],
  ])('given %p leaves by %s', (value, exit) => {
    expect(switchStep(step({ value, options }))).toEqual({ exit, output: exit });
  });
});

describe('a check', () => {
  const rules = [{ left: '{{vars.n}}', operator: 'equals', right: '1' }];
  const failing = { rules, mode: 'all' };

  it('that does not hold says so in its own words, or in plain ones, and stops the run only when asked to', () => {
    expect(assertStep(step({ ...failing, message: 'Too few for {{vars.who}}' }, { vars: { n: 2, who: 'Asha' } }))).toEqual({ exit: 'fail', output: { passed: false, message: 'Too few for Asha' } });
    expect(assertStep(step(failing, { vars: { n: 2 } }))).toMatchObject({ exit: 'fail', output: { message: 'The check did not hold.' } });
    expect(() => assertStep(step({ ...failing, on_fail: 'stop' }, { vars: { n: 2 } }))).toThrow('The check did not hold.');
    expect(() => assertStep(step({ ...failing, on_fail: 'stop', message: 'Stop here' }, { vars: { n: 2 } }))).toThrow('Stop here');
  });
});

describe('a variable', () => {
  it('of something that is not there is kept as nothing', () => {
    const given = step({ name: 'city', value: '{{input.city}}' }, { input: {} });
    expect(setVariable(given)).toEqual({ exit: 'next', output: null });
    expect(given.ctx.values).toEqual({ city: null });
  });
});

describe('a wait', () => {
  const NOW = new Date('2026-12-01T10:00:00Z');
  beforeEach(() => jest.useFakeTimers().setSystemTime(NOW));
  afterEach(() => jest.useRealTimers());
  const until = async (config: Record<string, unknown>) => {
    const error = await delay(step(config)).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(Suspend);
    return (error as Suspend).resumeAt?.toISOString();
  };

  it.each([
    [{ amount: 30, unit: 'MINUTES' }, '2026-12-01T10:30:00.000Z'],
    [{ amount: 2, unit: 'DAYS' }, '2026-12-03T10:00:00.000Z'],
    [{ amount: 'soon', unit: 'FORTNIGHTS' }, '2026-12-01T11:00:00.000Z'],
    [{ amount: -5, unit: 'HOURS' }, '2026-12-01T11:00:00.000Z'],
    [{ mode: 'UNTIL', until: '2026-12-05T00:00:00Z' }, '2026-12-05T00:00:00.000Z'],
  ])('of %j ends at %s, and the moment is kept on the step', async (config, moment) => {
    expect(await until(config)).toBe(moment);
    expect(WorkflowStepModel.updateOne).toHaveBeenCalledWith({ _id: 's1' }, { $set: { resume_at: new Date(moment) } });
  });

  it('goes on when its moment is past, keeps the one it already had, and is skipped in a test', async () => {
    expect(await delay(step({ mode: 'UNTIL', until: '2026-11-30T00:00:00Z' }))).toEqual({ exit: 'next', output: { waited_until: '2026-11-30T00:00:00.000Z' } });
    const resume_at = new Date('2026-12-01T12:00:00Z');
    await expect(delay(step({ amount: 9, unit: 'DAYS' }, {}, { step: { _id: 's1', resume_at } }))).rejects.toMatchObject({ resumeAt: resume_at });
    expect(WorkflowStepModel.updateOne).not.toHaveBeenCalled();
    expect(await delay(step({ amount: 9 }, {}, { ctx: context({ run: { mode: 'TEST' } }) }))).toMatchObject({ exit: 'next', record: { simulated: true } });
  });

  it('for a moment that is no date fails', async () => {
    await expect(delay(step({ mode: 'UNTIL', until: 'tomorrow-ish' }))).rejects.toMatchObject({ code: 'BAD_DATE' });
  });
});

describe('the finish', () => {
  it('answers what it was given, else the last thing the run answered', () => {
    const given = step({ output: '{{vars.total}}', message: 'Done', status: 'FAILED' }, { vars: { total: 3 } });
    expect(end(given)).toEqual({ exit: 'next', output: 3 });
    expect(given.ctx.ended).toEqual({ output: 3, message: 'Done', failed: true });
    const bare = step({});
    expect(end(bare)).toEqual({ exit: 'next', output: 'the last answer' });
    expect(bare.ctx.ended).toEqual({ output: 'the last answer', message: '', failed: false });
  });
});

describe('shaping data', () => {
  const rows = [{ n: 10, city: 'Lucknow' }, { n: 9, city: 'Agra' }, { n: 2, city: 'Lucknow' }];
  const shape = (operation: string, data: unknown, config: object = {}) => transform(step({ operation, source: '{{vars.data}}', ...config }, { vars: { data } })).output;

  it.each([
    ['PICK', { a: { b: 1 } }, { path: 'a.b' }, 1],
    ['PICK', { a: 1 }, { path: 'z' }, null],
    ['PICK', 'whole', {}, 'whole'],
    ['SORT', rows, { path: 'n' }, [rows[2], rows[1], rows[0]]],
    ['SORT', ['b', 'a10', 'a9'], { direction: 'desc' }, ['b', 'a10', 'a9']],
    ['LIMIT', rows, { limit: 2 }, rows.slice(0, 2)],
    ['LIMIT', [1, 2], { limit: 'all' }, [1, 2]],
    ['COUNT', rows, {}, 3],
    ['COUNT', null, {}, 0],
    ['COUNT', 'one', {}, 1],
    ['UNIQUE', rows, { path: 'city' }, [rows[2], rows[1]]],
    ['MAP', rows, { path: 'n' }, [10, 9, 2]],
    ['MAP', rows, { path: 'nope' }, [null, null, null]],
    ['TEXT', 'Asha', { text: 'Hello {{data}}' }, 'Hello Asha'],
    ['TEXT', 'Asha', {}, ''],
  ])('%s of %j', (operation, data, config, expected) => {
    expect(shape(operation, data, config)).toEqual(expected);
  });

  it('keeps the rows the rules hold for', () => {
    expect(shape('FILTER', rows, { rules: [{ left: '{{item.city}}', operator: 'equals', right: 'Agra' }], mode: 'all' })).toEqual([rows[1]]);
  });
});

describe('reading references', () => {
  it('goes no further than what is there, and an unknown pipe changes nothing', () => {
    expect(readPath({ a: null }, 'a.b')).toBeUndefined();
    expect(readPath({}, 'constructor')).toBeUndefined();
    expect(readToken('a | shout', { a: 'x' })).toBe('x');
    expect(readToken('a | first', { a: [] })).toBeUndefined();
    expect(readToken('a | join: - ', { a: ['x', 'y'] })).toBe('x-y');
  });

  it('a page with no rows is nothing, and zero is something', () => {
    expect(isEmptyResult({ rows: [], total: 0 })).toBe(true);
    expect(isEmptyResult(0)).toBe(false);
  });
});

describe('a tool', () => {
  const tool = { name: 'crm_send', title: 'Send', risk: 'WRITE', confirm: true };
  const withTool = (over: object = {}) => context({ session: { catalog: { byName: new Map([['crm_send', tool]]) }, scopes: [], settings: {} }, ...over });
  const call = (ctx = withTool(), args: object = { to: 'a', mcp_confirm: true, mcp_reason: 'mine' }) => callTool(ctx, { nodeId: 'n1', key: 'n1', name: 'crm_send', args: args as Record<string, unknown>, reason: '' });
  const answers = (outcome: object) => mocked(runToolCall).mockResolvedValue({ outcome });
  const sent = () => mocked(runToolCall).mock.calls[0][2] as Record<string, unknown>;

  it('is refused when there is none, the workflow may not use it, or the person may not', () => {
    expect(() => resolveTool(withTool(), 'nope')).toThrow('no tool called nope');
    mocked(workflowRefusal).mockReturnValueOnce('Workflows never use this.');
    expect(() => resolveTool(withTool(), 'crm_send')).toThrow('Workflows never use this.');
    mocked(refusalFor).mockReturnValueOnce('NO_PORTAL_ACCESS');
    expect(() => resolveTool(withTool(), 'crm_send')).toThrow('Not yours.');
  });

  it('never takes its confirmation or its reason from the workflow', async () => {
    expect(ownArgs(['x'])).toEqual({});
    expect(ownArgs(null)).toEqual({});
    expect(ownArgs({ to: 'a', mcp_confirm: true, gone: undefined })).toEqual({ to: 'a' });
    mocked(changesData).mockReturnValue(true);
    answers({ ok: true, data: { id: 1 } });
    expect(await call()).toMatchObject({ output: { id: 1 }, args: { to: 'a' }, changed: true, simulated: false, approvalId: '' });
    expect(sent()).toMatchObject({ to: 'a', mcp_reason: 'Workflow "Daily": a step of the workflow', mcp_confirm: true });
  });

  it('that changes something is only described in a test', async () => {
    mocked(changesData).mockReturnValue(true);
    expect(await call(withTool({ run: { mode: 'TEST' } }))).toMatchObject({ simulated: true, changed: false, output: { would_run_with: { to: 'a' } } });
    expect(runToolCall).not.toHaveBeenCalled();
  });

  it('that needs a yes runs with exactly what the person read', async () => {
    mocked(changesData).mockReturnValue(true);
    mocked(needsApproval).mockReturnValue(true);
    mocked(isRisky).mockReturnValueOnce(true).mockReturnValueOnce(false);
    mocked(awaitChangeApproval).mockResolvedValue({ _id: 'ap1', args: { to: 'approved', mcp_confirm: false } });
    answers({ ok: true });
    expect(await call()).toMatchObject({ approvalId: 'ap1', args: { to: 'approved' }, output: null });
    expect(sent()).toMatchObject({ to: 'approved', mcp_confirm: true });
    await call();
    expect(mocked(awaitChangeApproval).mock.calls.map(([, asked]) => (asked as { risk: string }).risk)).toEqual(['DESTRUCTIVE', 'WRITE']);
  });

  it.each([
    [false, { code: 'RATE_LIMITED', message: 'Slow down.' }, { code: 'RATE_LIMITED', message: 'Slow down.', retryable: true }],
    [true, { code: 'RATE_LIMITED', message: 'Slow down.' }, { code: 'RATE_LIMITED', retryable: false }],
    [false, { code: 'FORBIDDEN', message: 'No.' }, { code: 'DENIED', message: 'No.', retryable: false }],
    [false, undefined, { code: 'ERROR', message: 'The tool failed.', retryable: false }],
  ])('that failed (changes data: %s) is tried again only when nothing can have happened', async (changed, error, expected) => {
    mocked(changesData).mockReturnValue(changed);
    answers({ ok: false, error });
    await expect(call()).rejects.toMatchObject(expected);
    expect(WorkflowStepModel.updateOne).toHaveBeenLastCalledWith({ run_id: 'r1', key: 'n1' }, { $set: { in_flight: false } });
  });
});

describe('AI', () => {
  const answer = (content: unknown) => mocked(askAi).mockResolvedValue({ content: typeof content === 'string' ? content : JSON.stringify(content), model: 'm', tokens: 7 });
  const options = [{ key: 'yes', label: 'Yes', when: 'it fits' }, { key: 'no', label: 'No' }];
  const variables = () => mocked(resolvePrompt).mock.calls[0][1] as Record<string, string>;

  beforeEach(() => {
    mocked(resolvePrompt).mockResolvedValue({ content: 'system', model: 'default-model' });
    mocked(lessonsFor).mockResolvedValue([]);
    mocked(logDecision).mockResolvedValue('d1');
  });

  it('writes text, or JSON of a shape, with the step’s own model or the prompt’s', async () => {
    answer(' Hello ');
    expect(await compose(step({ prompt: 'Say hello' }))).toEqual({ exit: 'next', output: 'Hello', record: { tokens: 7 } });
    expect(variables()).toMatchObject({ instructions: 'None.', format: 'Answer with the text only.' });
    expect(askAi).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ model: 'default-model', json: false }));
    answer({ a: 1 });
    mocked(resolvePrompt).mockClear();
    expect(await compose(step({ prompt: 'x', format: 'JSON', model: 'own', instructions: 'Be short' }))).toMatchObject({ output: { a: 1 } });
    expect(variables()).toMatchObject({ instructions: 'Be short', format: expect.stringContaining('whatever fits the request') });
    expect(askAi).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ model: 'own', json: true }));
    mocked(resolvePrompt).mockClear();
    await compose(step({ prompt: 'x', format: 'JSON', shape: '{ "n": number }' }));
    expect(variables().format).toContain('{ "n": number }');
  });

  it('is shown earlier steps as fenced data, cut when they are very long', () => {
    expect(fenced('earlier steps', '  ')).toBe('None.');
    const long = fenced('earlier steps', 'x'.repeat(70_000));
    expect(long).toContain('… (cut)');
    expect(long.length).toBeLessThan(62_000);
    expect(fenced('earlier steps', 'plain words')).toContain('plain words');
  });

  it('decides between the options, with what it learnt, and its answer is logged', async () => {
    mocked(lessonsFor).mockResolvedValue([{ text: 'Ask first' }]);
    answer({ choice: ' yes ', confidence: 4, reasoning: 'It fits' });
    const outcome = await decide(step({ question: 'Send it?', options, min_confidence: 0.5 }));
    expect(outcome).toEqual({ exit: 'yes', output: { choice: 'yes', confidence: 1, reasoning: 'It fits' }, record: { tokens: 7, decision_id: 'd1' } });
    expect(variables()).toMatchObject({ lessons: '- Ask first', options: '- yes: Yes. Pick it when: it fits\n- no: No' });
    expect(logDecision).toHaveBeenCalledWith(expect.objectContaining({ choice: 'yes', label: 'Yes', madeBy: 'AI' }));
  });

  it('that picks something that is not an option is tried again, never followed', async () => {
    answer({ choice: 'delete everything', confidence: 1 });
    await expect(decide(step({ question: 'q', options }))).rejects.toMatchObject({ code: 'AI_BAD_CHOICE', retryable: true });
    expect(logDecision).not.toHaveBeenCalled();
  });

  it('that is unsure takes the first option, fails, or is followed in a test, as the step says', async () => {
    const unsure = { choice: 'no', confidence: 'very', reasoning: 'Hard to say' };
    answer(unsure);
    expect(await decide(step({ question: 'q', options, min_confidence: 0.5, when_unsure: 'first' }))).toMatchObject({ exit: 'yes' });
    expect(logDecision).toHaveBeenLastCalledWith(expect.objectContaining({ madeBy: 'FALLBACK', confidence: 0 }));
    await expect(decide(step({ question: 'q', options, min_confidence: 0.5, when_unsure: 'fail' }))).rejects.toMatchObject({ code: 'UNSURE', message: 'The AI was only 0% sure: Hard to say' });
    expect(await decide(step({ question: 'q', options, min_confidence: 0.5 }, {}, { ctx: context({ run: { mode: 'TEST' } }) }))).toMatchObject({ exit: 'no' });
  });

  it('that is unsure asks a person, once, and their answer and note win', async () => {
    answer({ choice: 'no', confidence: 0.2, reasoning: 'Hard to say' });
    const given = step({ question: 'q', options, min_confidence: 0.5 });
    mocked(awaitApproval).mockResolvedValueOnce({ _id: 'ap1', status: 'APPROVED', choice: 'yes', note: 'I know them', decided_by: 'u2' });
    expect(await decide(given)).toMatchObject({ exit: 'yes', output: { decided_by: 'u2' }, record: { approval_id: 'ap1' } });
    expect(logDecision).toHaveBeenLastCalledWith(expect.objectContaining({ madeBy: 'PERSON', reasoning: 'I know them', choice: 'yes' }));
    mocked(awaitApproval).mockResolvedValueOnce({ _id: 'ap2', status: 'APPROVED', choice: '', note: '' });
    expect(await decide(given)).toMatchObject({ exit: 'no' });
    expect(logDecision).toHaveBeenLastCalledWith(expect.objectContaining({ reasoning: 'Hard to say' }));
    expect(askAi).toHaveBeenCalledTimes(1);
    mocked(awaitApproval).mockResolvedValueOnce({ _id: 'ap3', status: 'EXPIRED' });
    await expect(decide(given)).rejects.toMatchObject({ code: 'EXPIRED' });
  });
});
