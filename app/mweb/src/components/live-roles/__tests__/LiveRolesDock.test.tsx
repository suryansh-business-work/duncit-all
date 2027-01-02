import { act, fireEvent, screen } from '@testing-library/react';
import { logs } from '@duncit/logs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LiveRolesDock from '../LiveRolesDock';
import { LIVE_DOCK_HEIGHT_VAR, publishDockHeight } from '../dockOffsets';
import { LIVE_ROLES_POLL_MS, useMyLiveRoles } from '../useMyLiveRoles';
import { livePod, renderLive, rolesMock, setHidden, settle } from './fixtures';

const dockHeight = () => document.documentElement.style.getPropertyValue(LIVE_DOCK_HEIGHT_VAR);

beforeEach(() => {
  vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
  const scroller = document.createElement('main');
  scroller.id = 'main-scroll';
  document.body.appendChild(scroller);
});

afterEach(() => {
  document.getElementById('main-scroll')?.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  setHidden(false);
});

const scrollTo = async (top: number) => {
  const scroller = document.getElementById('main-scroll') as HTMLElement;
  Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 2000 });
  Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 600 });
  await act(async () => {
    scroller.scrollTop = top;
    fireEvent.scroll(scroller);
  });
};

describe('LiveRolesDock', () => {
  it('draws nothing while nothing is live', async () => {
    renderLive(<LiveRolesDock />, [rolesMock({})]);
    await settle();

    expect(screen.queryByTestId('live-dock')).not.toBeInTheDocument();
    expect(screen.queryByTestId('live-dock-room')).not.toBeInTheDocument();
  });

  it('draws nothing when the read fails, and logs it', async () => {
    renderLive(<LiveRolesDock />, [rolesMock({}, { result: undefined, error: new Error('offline') })]);
    await settle();

    expect(screen.queryByTestId('live-dock')).not.toBeInTheDocument();
    expect(logs.mWeb.warn).toHaveBeenCalledWith('home', 'myLiveRoles', expect.objectContaining({ error: expect.anything() }));
  });

  it('shows a card per part, keeps room for itself, shrinks on scroll and opens the sheet', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 80.4 } as DOMRect);
    const view = renderLive(<LiveRolesDock />, [rolesMock({ venue: [livePod()], attending: [livePod()] })]);
    await settle();

    expect(screen.getByRole('region', { name: 'Live now' })).toBeInTheDocument();
    expect(screen.getByTestId('live-card-venue')).not.toHaveAttribute('data-compact');
    expect(screen.getByTestId('live-card-ticket')).toBeInTheDocument();
    expect(screen.getByTestId('live-dots')).toBeInTheDocument();
    expect(screen.getByTestId('live-fade')).toHaveAttribute('aria-hidden', 'true');
    // It stands clear of the venue's waiting-requests card, as the app's bar does.
    const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent).join('');
    expect(css).toMatch(/bottom:\s*calc\([^;}]*--duncit-venue-toast-room,\s*0px/);
    expect(dockHeight()).toBe('81px');
    expect(getComputedStyle(screen.getByTestId('live-dock-room')).height).toBe('81px');

    await scrollTo(400);
    expect(screen.getByTestId('live-card-venue')).toHaveAttribute('data-compact', 'true');
    expect(screen.queryByTestId('live-dots')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('live-card-venue'));
    expect(screen.getByTestId('live-event-detail')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('live-back'));
    await settle(500);
    expect(screen.queryByTestId('live-event-detail')).not.toBeInTheDocument();

    view.unmount();
    expect(dockHeight()).toBe('');
  });

  it('reads the counts again every minute while it is on screen, not while hidden', async () => {
    vi.useFakeTimers();
    renderLive(<LiveRolesDock />, [
      rolesMock({ hosting: [livePod()] }),
      rolesMock({ hosting: [livePod({ attended_count: 4 })] }),
    ]);
    await settle();
    expect(screen.getByTestId('live-card-host')).toHaveTextContent('3 of 10 in');

    setHidden(true);
    await settle(LIVE_ROLES_POLL_MS);
    expect(screen.getByTestId('live-card-host')).toHaveTextContent('3 of 10 in');

    setHidden(false);
    await settle(LIVE_ROLES_POLL_MS);
    await settle();
    expect(screen.getByTestId('live-card-host')).toHaveTextContent('4 of 10 in');
  });
});

describe('useMyLiveRoles reload', () => {
  function Probe() {
    const { roles, reload } = useMyLiveRoles();
    return (
      <button type="button" onClick={reload}>
        {roles ? roles.hosting.length : 'none'}
      </button>
    );
  }

  it('reads again on demand, and logs a reload that fails', async () => {
    renderLive(<Probe />, [
      rolesMock({}),
      rolesMock({ hosting: [livePod()] }),
      rolesMock({}, { result: undefined, error: new Error('offline') }),
    ]);
    await settle();
    expect(screen.getByRole('button')).toHaveTextContent('0');

    fireEvent.click(screen.getByRole('button'));
    await settle();
    await settle();
    expect(screen.getByRole('button')).toHaveTextContent('1');
    expect(logs.mWeb.warn).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button'));
    await settle();
    await settle();
    expect(logs.mWeb.warn).toHaveBeenCalled();
  });
});

describe('publishDockHeight', () => {
  it('does nothing without a node', () => {
    const onHeight = vi.fn();
    expect(publishDockHeight(onHeight)(null)).toBeUndefined();
    expect(onHeight).not.toHaveBeenCalled();
  });
});
