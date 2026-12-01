import { optionRows } from '../../graph/nodeKinds';
import { asText, isEmpty, readPath, renderValue, ruleRows, rulesHold, type Vars } from '../../graph/values';
import { WorkflowStepModel } from '../../models/workflowRun.model';
import { WorkflowStepError } from '../../workflow.constants';
import type { StepContext, StepOutcome } from '../context';
import { Suspend } from '../signals';

/** The steps that need nothing outside the run: conditions, waits and data shaping. */

export function condition({ config, vars }: StepContext): StepOutcome {
  const yes = rulesHold(ruleRows(config.rules), config.mode, vars);
  return { exit: yes ? 'yes' : 'no', output: yes };
}

export function switchStep({ config, vars }: StepContext): StepOutcome {
  const value = asText(renderValue(config.value, vars)).trim().toLowerCase();
  const hit = optionRows(config.options).find((row) => (row.when || row.key).toLowerCase() === value);
  return { exit: hit?.key ?? 'other', output: hit?.key ?? 'other' };
}

export function assertStep({ config, vars }: StepContext): StepOutcome {
  const passed = rulesHold(ruleRows(config.rules), config.mode, vars);
  const message = asText(renderValue(config.message ?? '', vars));
  if (passed) return { exit: 'pass', output: { passed: true, message: '' } };
  if (config.on_fail === 'stop') throw new WorkflowStepError('CHECK_FAILED', message || 'The check did not hold.');
  return { exit: 'fail', output: { passed: false, message: message || 'The check did not hold.' } };
}

export const merge = (): StepOutcome => ({ exit: 'next', output: null });

export function setVariable({ ctx, config, vars }: StepContext): StepOutcome {
  const value = renderValue(config.value, vars) ?? null;
  ctx.values[String(config.name)] = value;
  return { exit: 'next', output: value };
}

const UNIT_MS: Readonly<Record<string, number>> = { MINUTES: 60_000, HOURS: 3_600_000, DAYS: 86_400_000 };

function delayUntil({ config, vars }: StepContext): Date {
  if (config.mode === 'UNTIL') {
    const until = new Date(asText(renderValue(config.until, vars)));
    if (Number.isNaN(until.getTime())) throw new WorkflowStepError('BAD_DATE', 'The moment to wait until is not a date.');
    return until;
  }
  return new Date(Date.now() + Math.max(1, Number(config.amount) || 1) * (UNIT_MS[String(config.unit)] ?? UNIT_MS.HOURS));
}

export async function delay(step: StepContext): Promise<StepOutcome> {
  if (step.ctx.run.mode === 'TEST') return { exit: 'next', output: { skipped_in_test: true }, record: { simulated: true } };
  const until = step.step.resume_at ?? delayUntil(step);
  if (until.getTime() <= Date.now()) return { exit: 'next', output: { waited_until: until.toISOString() } };
  if (!step.step.resume_at) await WorkflowStepModel.updateOne({ _id: step.step._id }, { $set: { resume_at: until } });
  throw new Suspend('DELAY', until);
}

export function end({ ctx, config, vars }: StepContext): StepOutcome {
  const rendered = renderValue(config.output ?? '', vars);
  const output = isEmpty(rendered) ? ctx.last.output : rendered;
  const message = asText(renderValue(config.message ?? '', vars));
  ctx.ended = { output, message, failed: config.status === 'FAILED' };
  return { exit: 'next', output };
}

const listOf = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  return isEmpty(value) ? [] : [value];
};
const at = (item: unknown, path: string): unknown => (path ? readPath(item, path) : item);

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return asText(a).localeCompare(asText(b), 'en', { numeric: true });
}

type Operation = (source: unknown, config: Record<string, unknown>, vars: Vars) => unknown;

const OPERATIONS: Readonly<Record<string, Operation>> = {
  PICK: (source, config) => at(source, asText(config.path)) ?? null,
  FILTER: (source, config, vars) => {
    const rules = ruleRows(config.rules);
    return listOf(source).filter((item, index) => rulesHold(rules, config.mode, { ...vars, item, index }));
  },
  SORT: (source, config) => {
    const sign = config.direction === 'desc' ? -1 : 1;
    const path = asText(config.path);
    return [...listOf(source)].sort((a, b) => sign * compareValues(at(a, path), at(b, path)));
  },
  LIMIT: (source, config) => listOf(source).slice(0, Math.max(1, Number(config.limit) || 10)),
  COUNT: (source) => listOf(source).length,
  UNIQUE: (source, config) => {
    const path = asText(config.path);
    return [...new Map(listOf(source).map((item) => [asText(at(item, path)), item])).values()];
  },
  MAP: (source, config) => listOf(source).map((item) => at(item, asText(config.path)) ?? null),
  TEXT: (source, config, vars) => asText(renderValue(config.text ?? '', { ...vars, data: source })),
};

export function transform({ config, vars }: StepContext): StepOutcome {
  const run = OPERATIONS[asText(config.operation)];
  if (!run) throw new WorkflowStepError('BAD_CONFIG', 'This step does not say what to do with the data.');
  return { exit: 'next', output: run(renderValue(config.source, vars), config, vars) };
}
