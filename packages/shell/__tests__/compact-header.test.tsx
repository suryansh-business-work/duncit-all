/**
 * The narrow header: the portal's buttons, Tasks and the Agent sit in one menu,
 * and the Agent's drawer can be opened from there instead of its edge tab.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AgentDockTab } from '../src/chrome/agent/AgentDockTab';
import { AgentLauncher } from '../src/chrome/agent/AgentLauncher';
import { HeaderOverflowMenu } from '../src/chrome/HeaderOverflowMenu';
import { WorkspaceContext } from '../src/workspace/context';
import { aboveFooter, FOOTER_STYLES } from '../src/workspace/footer';

const jobs = vi.hoisted(() => ({ api: null as { jobs: unknown[] } | null }));
vi.mock('../src/background-jobs/backgroundJobsContext', () => ({ useBackgroundJobs: () => jobs.api }));
vi.mock('../src/background-jobs/BackgroundJobsIndicator', () => ({ BackgroundJobsIndicator: () => <span>tasks-entry</span> }));

beforeEach(() => {
  jobs.api = null;
});

const badge = () => document.querySelector('.MuiBadge-badge') as HTMLElement;

describe('HeaderOverflowMenu', () => {
  it('holds the portal’s buttons and Tasks, mounted even while the menu is shut', () => {
    render(<HeaderOverflowMenu actions={<button type="button">Add upload</button>} />);

    const more = screen.getByTestId('shell-header-more');
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Add upload')).toBeInTheDocument();
    expect(screen.getByText('tasks-entry')).toBeInTheDocument();
    expect(screen.queryByTestId('shell-header-agent')).toBeNull();
    expect(badge().className).toContain('MuiBadge-invisible');
  });

  it('opens on a press, offers the Agent and shuts once something in it is chosen', () => {
    const onOpenAgent = vi.fn();
    render(<HeaderOverflowMenu onOpenAgent={onOpenAgent} />);
    const more = screen.getByTestId('shell-header-more');

    fireEvent.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByTestId('shell-header-agent'));

    expect(onOpenAgent).toHaveBeenCalledTimes(1);
    expect(more).toHaveAttribute('aria-expanded', 'false');
  });

  it('shuts on Escape', () => {
    render(<HeaderOverflowMenu />);
    const more = screen.getByTestId('shell-header-more');
    fireEvent.click(more);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(more).toHaveAttribute('aria-expanded', 'false');
  });

  it('puts a dot on the button while there are tasks to look at', () => {
    jobs.api = { jobs: [{ id: 'j1' }] };
    render(<HeaderOverflowMenu />);

    expect(badge().className).not.toContain('MuiBadge-invisible');
  });
});

describe('AgentLauncher opened from outside', () => {
  const mount = (props: Parameters<typeof AgentLauncher>[0]) =>
    render(
      <MockedProvider mocks={[]}>
        <AgentLauncher {...props} />
      </MockedProvider>,
    );

  it('draws no edge tab when it is not docked', () => {
    mount({ docked: false });

    expect(screen.queryByTestId('shell-agent-dock-tab')).toBeNull();
    expect(screen.queryByTestId('shell-agent-close')).toBeNull();
  });

  it('opens when told to and says when it is closed', async () => {
    const onClose = vi.fn();
    mount({ docked: false, open: true, onClose });

    await act(async () => {
      fireEvent.click(screen.getByTestId('shell-agent-close'));
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('the footer height every floating thing shares', () => {
  it('is declared on the root and added under whatever floats', () => {
    expect(FOOTER_STYLES[':root']['--duncit-footer-height']).toBe('40px');
    expect(aboveFooter('16px')).toBe('calc(var(--duncit-footer-height, 0px) + 16px + env(safe-area-inset-bottom))');
  });
});

describe('AgentDockTab on the left edge', () => {
  it('keeps its own height from the top there, and above the floating video only on the right', () => {
    const { rerender } = render(
      <WorkspaceContext.Provider value={{ agent: { edge: 'LEFT', offset: 0 }, moveAgent: vi.fn() } as never}>
        <AgentDockTab onOpen={vi.fn()} />
      </WorkspaceContext.Provider>,
    );
    const left = getComputedStyle(screen.getByTestId('shell-agent-dock-tab'));
    expect(left.top).toBe('0px');
    expect(left.left).toBe('0px');

    rerender(
      <WorkspaceContext.Provider value={{ agent: { edge: 'RIGHT', offset: 0 }, moveAgent: vi.fn() } as never}>
        <AgentDockTab onOpen={vi.fn()} />
      </WorkspaceContext.Provider>,
    );
    expect(getComputedStyle(screen.getByTestId('shell-agent-dock-tab')).right).toBe('0px');
  });
});
