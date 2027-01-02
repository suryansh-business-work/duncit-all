import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { Settings } from '../../../lib/types';
import GeneralForm from './general.form';
import { buildGeneralSchema, generalValues } from './general.types';

// The model picker reads the model list from the API; the form only has to place it.
vi.mock('@duncit/shell', async (io) => ({
  ...(await io<typeof import('@duncit/shell')>()),
  useTranslation: () => ({ t }),
  RhfModelSelect: ({ label }: { label: string }) => <div>{label}</div>,
}));

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildGeneralSchema(t as never);
const settings: Settings = {
  paused: false,
  paused_by_name: '',
  paused_at: null,
  default_model: '',
  allow_agents: true,
  max_parallel_runs: 4,
  max_runs_per_day: 500,
  approval_hours: 72,
  retention_days: 180,
  notify_approvals_email: true,
  always_ask_categories: ['finance'],
  blocked_tools: [],
};
const issues = (over: Record<string, unknown>) => {
  const result = schema.safeParse({ ...generalValues(settings), ...over });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('the general settings', () => {
  it('carry only their own half of the settings', () => {
    expect(generalValues(settings)).toEqual({ default_model: '', allow_agents: true, max_parallel_runs: 4, max_runs_per_day: 500, approval_hours: 72, retention_days: 180, notify_approvals_email: true });
    expect(issues({})).toEqual([]);
  });

  it('hold every number to the server’s bounds', () => {
    expect(issues({ max_parallel_runs: 0 })).toEqual(['max_parallel_runs: workflows.settings.range:{"min":1,"max":20}']);
    expect(issues({ max_runs_per_day: 10_001 })).toEqual(['max_runs_per_day: workflows.settings.range:{"min":1,"max":10000}']);
    expect(issues({ approval_hours: 721 })).toEqual(['approval_hours: workflows.settings.range:{"min":1,"max":720}']);
    expect(issues({ retention_days: 6 })).toEqual(['retention_days: workflows.settings.range:{"min":7,"max":1095}']);
    expect(issues({ retention_days: 30.5 })).toEqual(['retention_days: workflows.settings.whole']);
    expect(issues({ retention_days: '30' })).toEqual([]);
  });
});

describe('the general settings form', () => {
  it('says what each number and the email switch do', () => {
    render(<GeneralForm settings={settings} busy={false} onSubmit={vi.fn()} />);
    const number = (name: string) => screen.getByRole('spinbutton', { name });
    expect(number('workflows.settings.parallel')).toHaveAccessibleDescription('workflows.settings.parallelHint');
    expect(number('workflows.settings.perDay')).toHaveAccessibleDescription('workflows.settings.perDayHint');
    expect(number('workflows.settings.approvalHours')).toHaveAccessibleDescription('workflows.settings.approvalHoursHint');
    expect(number('workflows.settings.retention')).toHaveAccessibleDescription('workflows.settings.retentionHint');
    expect(screen.getByRole('switch', { name: 'workflows.settings.emailApprovals' })).toHaveAccessibleDescription(
      'workflows.settings.emailApprovalsHint',
    );
  });
});
