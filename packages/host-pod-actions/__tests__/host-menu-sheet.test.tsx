/**
 * The same host actions laid out as a bottom sheet (a phone): the everyday four
 * as tiles, the pod's links and the rarer actions folded away. The dropdown's
 * rules still apply, so what is checked here is where each action sits, that it
 * still runs, and that a closed one still says why.
 */
import { MockedProvider } from '@apollo/client/testing/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import HostPodActionsMenu from '../src/HostPodActionsMenu';
import { HostPodActionsProvider } from '../src/HostPodActionsProvider';
import { hostActionsConfig, labelsFor } from './host-actions-config';

const labels = labelsFor();
const theme = createTheme();

const settle = async () => {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
};

const openSheet = async (over: Record<string, unknown> = {}) => {
  const handlers = {
    onScan: vi.fn(),
    onSeeAttendance: vi.fn(),
    onChallenges: vi.fn(),
    onSlotRequest: vi.fn(),
    onChatWithVenue: vi.fn(),
    onComplete: vi.fn(),
    onEdit: vi.fn(),
    onHostAgain: vi.fn(),
    onClubAdmin: vi.fn(),
    onRequestChange: vi.fn(),
    onCancel: vi.fn(),
    onOpenFeedback: vi.fn(),
    onShareFeedback: vi.fn(),
    onCopyFeedback: vi.fn(),
  };
  const view = render(
    <MockedProvider mocks={[]}>
      <ThemeProvider theme={theme}>
        <HostPodActionsProvider {...hostActionsConfig()}>
          <HostPodActionsMenu
            podTitle="Sunday Badminton"
            podId="p1"
            canComplete
            sheet={{ moreLabel: 'More options' }}
            chatWithVenueLabel="Chat with venue"
            requestChangeLabel="Request change"
            {...handlers}
            {...over}
          />
        </HostPodActionsProvider>
      </ThemeProvider>
    </MockedProvider>
  );
  fireEvent.click(view.container.querySelector('button') as HTMLElement);
  await settle();
  return handlers;
};

const byId = (key: string) => screen.queryByTestId(`host-pod-actions-${key}-p1`);
const action = (key: string) => screen.queryByTestId(`host-pod-action-${key}-p1`);
const press = (key: string) => fireEvent.click(action(key) as HTMLElement);
const unfold = (key: 'links' | 'more') => fireEvent.click(byId(key) as HTMLElement);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('HostPodActionsMenu as a sheet', () => {
  it('opens a titled dialog with the everyday actions as tiles and the rest folded', async () => {
    await openSheet();
    expect(screen.getByRole('dialog', { name: 'Sunday Badminton' })).toBeTruthy();
    for (const key of ['scan', 'attendance', 'venue-chat', 'edit']) {
      expect(action(key)?.getAttribute('role')).not.toBe('menuitem');
    }
    for (const key of ['challenges', 'slot-request', 'complete']) {
      expect(action(key)?.getAttribute('role')).toBe('menuitem');
    }
    expect(action('cancel')).toBeNull();
    expect(action('host-again')).toBeNull();
    expect(byId('links')?.getAttribute('aria-expanded')).toBe('false');
    expect(byId('more')?.textContent).toContain(labels.cancelPod);
  });

  it.each([
    ['scan', 'onScan'],
    ['attendance', 'onSeeAttendance'],
    ['venue-chat', 'onChatWithVenue'],
    ['edit', 'onEdit'],
    ['challenges', 'onChallenges'],
    ['slot-request', 'onSlotRequest'],
    ['complete', 'onComplete'],
  ] as const)('runs %s and closes', async (key, handler) => {
    const handlers = await openSheet();
    press(key);
    expect(handlers[handler]).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['host-again', 'onHostAgain'],
    ['club-admin', 'onClubAdmin'],
    ['request-change', 'onRequestChange'],
    ['cancel', 'onCancel'],
  ] as const)('runs %s from More options', async (key, handler) => {
    const handlers = await openSheet();
    unfold('more');
    press(key);
    expect(handlers[handler]).toHaveBeenCalledTimes(1);
  });

  it('tints every open action the brand colour, keeping red for cancel', async () => {
    await openSheet();
    unfold('more');
    const icon = (key: string) => action(key)?.querySelector('svg')?.getAttribute('class');
    for (const key of ['challenges', 'slot-request', 'complete', 'request-change']) {
      expect(icon(key)).toContain('MuiSvgIcon-colorPrimary');
    }
    expect(icon('cancel')).toContain('MuiSvgIcon-colorError');
  });

  it("keeps the pod's links in their own fold", async () => {
    const handlers = await openSheet();
    expect(action('feedback-link')).toBeNull();
    unfold('links');
    press('feedback-link');
    expect(handlers.onOpenFeedback).toHaveBeenCalledTimes(1);
  });

  it('greys what an ended pod can no longer do and says why once', async () => {
    const handlers = await openSheet({ scanWindow: 'CLOSED', canAmend: false, canComplete: false });
    expect((action('scan') as HTMLButtonElement).disabled).toBe(true);
    expect((action('edit') as HTMLButtonElement).disabled).toBe(true);
    expect((action('attendance') as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getAllByText(labels.amendClosed)).toHaveLength(1);
    unfold('more');
    expect(action('cancel')?.getAttribute('aria-disabled')).toBe('true');
    expect(handlers.onEdit).not.toHaveBeenCalled();
  });

  it('drops what a venue-refused pod never had', async () => {
    await openSheet({
      venueRejected: true,
      chatWithVenueLabel: undefined,
      requestChangeLabel: undefined,
    });
    for (const key of ['scan', 'attendance', 'venue-chat', 'complete']) {
      expect(action(key)).toBeNull();
    }
    expect(byId('links')).toBeNull();
    unfold('more');
    expect(action('request-change')).toBeNull();
    expect(action('cancel')).not.toBeNull();
  });

  it('closes on Escape without running anything', async () => {
    const handlers = await openSheet();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 600);
      });
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(Object.values(handlers).every((spy) => spy.mock.calls.length === 0)).toBe(true);
  });
});
