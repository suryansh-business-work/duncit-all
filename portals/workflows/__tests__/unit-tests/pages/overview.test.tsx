import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { chartLabelled, optionAt, resetCharts } from '../../mocks/charts';
import { dashboard, settings } from '../../mocks/fixtures';
import { renderPage, type Answers } from '../../testkit';

vi.mock('react-chartjs-2', () => import('../../mocks/charts'));
// The draggable grid belongs to @duncit/dashboard (its own suite); here its widgets are under test.
vi.mock('@duncit/dashboard', () => ({
  DuncitDashboard: ({ dashboardId, header, widgets }: { dashboardId: string; header: ReactNode; widgets: readonly { id: string; title?: string; content: ReactNode }[] }) => (
    <div data-testid={dashboardId}>
      {header}
      {widgets.map((widget) => (
        <section key={widget.id} aria-label={widget.title ?? widget.id}>
          {widget.content}
        </section>
      ))}
    </div>
  ),
}));
vi.mock('@duncit/shell', async (io) => ({
  ...(await io<typeof import('@duncit/shell')>()),
  RhfModelSelect: ({ label }: { label: string }) => <div>{label}</div>,
}));

import DashboardPage from '../../../src/pages/dashboard/DashboardPage';
import SettingsPage from '../../../src/pages/settings/SettingsPage';

beforeEach(() => resetCharts());

describe('the dashboard', () => {
  const open = async (over = {}, at = '/') => {
    const view = renderPage(<DashboardPage />, { answers: { WorkflowDashboard: () => ({ workflowDashboard: dashboard(over) }) }, at });
    await screen.findByTestId('workflows.overview');
    return view;
  };
  const widget = (name: string) => screen.getByRole('region', { name });

  it('opens on its own panels: no greeting, no roles', async () => {
    const view = await open();
    expect(screen.getByRole('heading', { level: 1, name: 'Workflows dashboard' })).toBeInTheDocument();
    expect(screen.queryByText(/Welcome back/)).not.toBeInTheDocument();
    expect(view.sent('WorkflowDashboard')).toEqual({ days: 30 });
  });

  it('shows the figures of the window, each leading to its list', async () => {
    await open();
    const kpis = screen.getByTestId('workflow-kpis');
    for (const text of ['20', '75%', '1 min 5 s', 'of 8', '2 to review']) expect(kpis).toHaveTextContent(text);
    expect(within(kpis).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/runs', '/runs', '/runs', '/runs', '/runs', '/approvals', '/workflows', '/decisions']);
  });

  it('draws what the runs came to and how long they took, day by day', async () => {
    await open();
    const runs = chartLabelled('20 runs in 30 days');
    expect(runs?.data.labels).toHaveLength(30);
    expect(runs?.data.datasets.map((set) => set.label)).toEqual(['Succeeded', 'Failed', 'Stopped']);
    expect((optionAt(runs, 'scales.y.ticks.callback') as (value: number) => string)(1200)).toBe('1,200');
    const time = chartLabelled('Average time a day');
    expect(time?.data.datasets[0].data.filter((value) => value === 4.2).length).toBeLessThanOrEqual(1);
  });

  it('says what runs now, what waits, what comes and why runs fail', async () => {
    await open();
    expect(within(widget('Running now')).getByRole('link')).toHaveAttribute('href', '/runs/r9');
    expect(widget('Running now')).toHaveTextContent('1 min 1 s');
    expect(widget('Approvals waiting')).toHaveTextContent('Save 7 drafts?');
    expect(within(widget('Coming up')).getByRole('link')).toHaveAttribute('href', '/workflows/w1');
    expect(widget('Most used')).toHaveTextContent('Times: 12, Failed: 1');
    expect(widget('Most used')).toHaveTextContent('92%');
    expect(widget('Why runs fail')).toHaveTextContent('The post was refused');
  });

  it('says so where there is nothing', async () => {
    await open({ running: [], waiting: [], upcoming: [], top_workflows: [], failure_causes: [], by_day: [], paused: true });
    for (const text of ['Nothing is running.', 'Nothing waits for you.', 'Nothing is scheduled.', 'No runs in this period.', 'Nothing failed.', 'All workflows are paused']) expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('shows another period, kept in the link', async () => {
    const view = await open({}, '/?days=7');
    expect(view.sent('WorkflowDashboard')).toEqual({ days: 7 });
    fireEvent.click(screen.getByRole('button', { name: 'Last 90 days' }));
    await waitFor(() => expect(view.sent('WorkflowDashboard')).toEqual({ days: 90 }));
    expect(screen.getByTestId('where')).toHaveTextContent('/?days=90');
    fireEvent.click(screen.getByRole('button', { name: 'Last 90 days' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/?days=90');
  });

  it('says why it cannot be read', async () => {
    renderPage(<DashboardPage />, {
      answers: {
        WorkflowDashboard: () => {
          throw new Error('Access Denied');
        },
      },
    });
    expect(await screen.findByText('Access Denied')).toBeInTheDocument();
  });
});

describe('the settings', () => {
  const open = async (over = {}, answers: Answers = {}, at = '/settings') => {
    const view = renderPage(<SettingsPage />, {
      answers: {
        WorkflowSettings: () => ({ workflowSettings: settings(over) }),
        WorkflowToolCategories: () => ({ workflowToolCategories: [{ __typename: 'WorkflowToolCategory', key: 'users', label: 'Users', count: 9 }] }),
        ...answers,
      },
      at,
    });
    await screen.findByRole('heading', { level: 1, name: 'Workflow settings' });
    await screen.findByText('Pause everything');
    return view;
  };

  it('pause everything after a yes, and carry on', async () => {
    let paused = false;
    const view = await open(
      {},
      {
        WorkflowSettings: () => ({ workflowSettings: settings(paused ? { paused: true, paused_by_name: 'Asha Rao', paused_at: '2026-12-01T09:00:00.000Z' } : {}) }),
        PauseAllWorkflows: () => {
          paused = true;
          return { pauseAllWorkflows: settings({ paused: true }) };
        },
        ResumeAllWorkflows: () => {
          paused = false;
          return { resumeAllWorkflows: settings() };
        },
      }
    );
    fireEvent.click(screen.getByRole('button', { name: 'Pause all workflows' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(view.count('PauseAllWorkflows')).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Pause all workflows' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Pause all workflows' }));
    expect(await screen.findByText(/Paused by Asha Rao/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Resume all workflows' }));
    expect(await screen.findByText('Workflows run again.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Pause all workflows' })).toBeInTheDocument();
  });

  it('hold how workflows run to the server’s bounds', async () => {
    const view = await open({}, { UpdateWorkflowSettings: () => ({ updateWorkflowSettings: settings({ max_parallel_runs: 6 }) }) });
    const form = screen.getByTestId('workflow-general-form');
    expect(within(form).getByRole('button', { name: 'Save' })).toBeDisabled();
    const parallel = within(form).getByRole('spinbutton', { name: 'Runs at the same time' });
    fireEvent.change(parallel, { target: { value: '21' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await within(form).findByText('Between 1 and 20.')).toBeInTheDocument();
    fireEvent.change(parallel, { target: { value: '6' } });
    fireEvent.click(within(form).getByRole('switch', { name: 'Allow AI agents' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Settings saved')).toBeInTheDocument();
    expect(view.sent('UpdateWorkflowSettings')).toEqual({ input: { default_model: '', allow_agents: false, max_parallel_runs: 6, max_runs_per_day: 500, approval_hours: 72, retention_days: 180, notify_approvals_email: true } });
  });

  it('say what always waits for a person, and what no workflow may use', async () => {
    const view = await open({}, { UpdateWorkflowSafety: () => ({ updateWorkflowSafety: settings() }) });
    fireEvent.click(screen.getByRole('tab', { name: 'Safety' }));
    const form = await screen.findByTestId('workflow-safety-form');
    fireEvent.mouseDown(within(form).getByRole('combobox', { name: /Areas where every change/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Users' }));
    fireEvent.change(within(form).getByRole('textbox', { name: 'Tools no workflow may use', hidden: true }), { target: { value: 'finance_send_money\n' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save', hidden: true }));
    await waitFor(() => expect(view.sent('UpdateWorkflowSafety')).toEqual({ input: { always_ask_categories: ['finance', 'users'], blocked_tools: ['finance_send_money'] } }));
  });
});
