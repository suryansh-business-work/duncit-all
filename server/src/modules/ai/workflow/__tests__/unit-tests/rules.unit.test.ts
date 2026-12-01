import { isRisky, needsApproval } from '../../engine/approvalRules';
import type { WorkflowInput } from '../../graph/graph.types';
import { effectiveness, rowFigures, scoreParts, sinceDays } from '../../services/insights.service';
import { resolveInputs } from '../../services/runs.service';
import { nextMoments, nextRun, previewCron } from '../../services/schedules.service';

type Tool = Parameters<typeof needsApproval>[0]['tool'];
const tool = (patch: Partial<Tool> = {}): Tool => ({ name: 'crm_create_x', risk: 'WRITE', confirm: false, outward: false, category: 'crm', ...patch });
const ask = (patch: Partial<Parameters<typeof needsApproval>[0]> = {}) => needsApproval({ tool: tool(), mode: 'RISKY', nodeId: 'n', trusted: [], alwaysAsk: ['finance'], ...patch });
const trust = [{ node_id: 'n', tool: 'crm_create_x', by: 'u', at: new Date() }];

describe('needsApproval', () => {
  it('never holds back a read', () => {
    expect(ask({ tool: tool({ risk: 'READ', category: 'finance' }), mode: 'ALWAYS' })).toBe(false);
  });

  it('holds back every change, the risky ones, or none, as the workflow says', () => {
    expect(ask({ mode: 'ALWAYS' })).toBe(true);
    expect(ask()).toBe(false);
    expect(ask({ tool: tool({ risk: 'DESTRUCTIVE' }) })).toBe(true);
    expect(ask({ tool: tool({ confirm: true }) })).toBe(true);
    expect(ask({ tool: tool({ outward: true }) })).toBe(true);
    expect(ask({ tool: tool({ risk: 'DESTRUCTIVE' }), mode: 'TRUSTED' })).toBe(false);
  });

  it('lets a trusted step through with its own tool only', () => {
    expect(ask({ mode: 'ALWAYS', trusted: trust })).toBe(false);
    expect(ask({ mode: 'ALWAYS', trusted: trust, nodeId: 'other' })).toBe(true);
    expect(ask({ mode: 'ALWAYS', trusted: trust, tool: tool({ name: 'crm_delete_x' }) })).toBe(true);
  });

  it('always holds back what the safety settings name, whatever is trusted', () => {
    expect(ask({ tool: tool({ category: 'finance' }), mode: 'TRUSTED', trusted: trust })).toBe(true);
    expect(ask({ tool: tool({ alsoIn: ['finance'] }), mode: 'TRUSTED' })).toBe(true);
    expect(isRisky(tool())).toBe(false);
  });
});

describe('schedules', () => {
  const at = new Date('2026-12-01T00:00:00Z');

  it('names the next moments in the time zone', () => {
    expect(nextMoments('0 9 * * 1', 'Asia/Kolkata', 2, at).map((moment) => moment.toISOString())).toEqual(['2026-12-07T03:30:00.000Z', '2026-12-14T03:30:00.000Z']);
  });

  it('refuses what is not a cron, an unknown zone, seconds, and too often', () => {
    expect(() => nextMoments('every day', 'UTC', 1)).toThrow('five cron fields');
    expect(() => nextMoments('99 9 * * *', 'UTC', 1)).toThrow('not a cron schedule');
    expect(() => nextMoments('0 9 * * *', 'Mars/Base', 1)).toThrow('not a cron schedule');
    expect(() => previewCron('* * * * *', 'UTC')).toThrow('every 5 minutes at most');
    expect(previewCron('*/5 * * * *', 'UTC').next).toHaveLength(5);
  });

  it('is due only while it is on, inside its window and not used up', () => {
    const base = { cron: '0 9 * * *', timezone: 'UTC', enabled: true, starts_at: null, ends_at: null, max_runs: 0, run_count: 0 };
    expect(nextRun(base, at)?.toISOString()).toBe('2026-12-01T09:00:00.000Z');
    expect(nextRun({ ...base, enabled: false }, at)).toBeNull();
    expect(nextRun({ ...base, max_runs: 2, run_count: 2 }, at)).toBeNull();
    expect(nextRun({ ...base, starts_at: new Date('2026-12-05T09:00:00Z') }, at)?.toISOString()).toBe('2026-12-05T09:00:00.000Z');
    expect(nextRun({ ...base, ends_at: new Date('2026-12-01T08:00:00Z') }, at)).toBeNull();
  });
});

describe('effectiveness', () => {
  const counted = { run_count: 10, success_count: 8, failure_count: 2, empty_count: 2, rating_sum: 8, rating_count: 2, total_ms: 5000 };

  it('weighs what is known and leaves out what nobody measured', () => {
    expect(scoreParts(counted, 0.5)).toEqual({ success_rate: 0.8, useful_rate: 0.75, rating: 0.8, decision_accuracy: 0.5 });
    expect(effectiveness({ success_rate: 1, useful_rate: null, rating: null, decision_accuracy: null })).toBe(100);
    expect(effectiveness(scoreParts(counted, 0.5))).toBe(74);
    expect(effectiveness({ success_rate: null, useful_rate: null, rating: null, decision_accuracy: null })).toBeNull();
  });

  it('shows nothing, not zero, for a workflow that never ran', () => {
    expect(rowFigures({ ...counted, run_count: 0, success_count: 0, failure_count: 0, rating_count: 0, total_ms: 0 })).toEqual({ success_rate: null, average_ms: null, rating: null, effectiveness: null });
    expect(rowFigures(counted)).toMatchObject({ average_ms: 500, rating: 4 });
  });

  it('looks back between a day and a year', () => {
    expect(sinceDays(0, 1_000 * 86_400_000).getTime()).toBe(999 * 86_400_000);
    expect(sinceDays(9999, 1_000 * 86_400_000).getTime()).toBe(635 * 86_400_000);
    expect(sinceDays(null, 1_000 * 86_400_000).getTime()).toBe(970 * 86_400_000);
  });
});

describe('resolveInputs', () => {
  const field = (patch: Partial<WorkflowInput>): WorkflowInput => ({ key: 'k', label: 'K', type: 'TEXT', required: false, default_value: '', help: '', options: [], ...patch });
  const one = (patch: Partial<WorkflowInput>, value: unknown) => resolveInputs([field(patch)], { k: value, other: 1 }).k;

  it('answers each input as its type, and nothing that was not asked for', () => {
    expect(resolveInputs([field({})], { k: 'a', other: 1 })).toEqual({ k: 'a' });
    expect(one({ type: 'NUMBER' }, '7')).toBe(7);
    expect(one({ type: 'BOOLEAN' }, 'TRUE')).toBe(true);
    expect(one({ type: 'BOOLEAN' }, '')).toBe(false);
    expect(one({ type: 'JSON' }, '[1]')).toEqual([1]);
    expect(one({ type: 'JSON' }, { a: 1 })).toEqual({ a: 1 });
    expect(one({ default_value: 'x' }, '')).toBe('x');
    expect(one({}, null)).toBeNull();
    expect(one({ type: 'SELECT', options: ['a'] }, 'a')).toBe('a');
    expect(one({ type: 'DATE' }, '2026-12-01')).toBe('2026-12-01');
  });

  it('says which input is wrong and why', () => {
    expect(() => one({ required: true }, '')).toThrow('K is required');
    expect(() => one({ type: 'NUMBER' }, 'x')).toThrow('K must be a number');
    expect(() => one({ type: 'SELECT', options: ['a', 'b'] }, 'c')).toThrow('K must be one of a, b');
    expect(() => one({ type: 'DATE' }, 'soon')).toThrow('K must be a date');
    expect(() => one({ type: 'JSON' }, '{')).toThrow('K is not JSON');
  });
});
