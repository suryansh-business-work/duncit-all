import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { mountReputation, NOW, sentAs, serverError, STAY_PENDING, VENUE, settingsAnswer, type ScriptedResult, type SentOperation } from './reputationFixtures';

const PENDING_SECTIONS = {
  VenueReputationDashboard: STAY_PENDING,
  VenueReputationReplies: STAY_PENDING,
  VenueReputationOwnerFeedback: STAY_PENDING,
  VenueReputationGoogleReviews: STAY_PENDING,
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Reviews & ratings: switched on and off', () => {
  it('shows the calm notice while Reviews & ratings is off, and asks the server nothing', async () => {
    const sent: SentOperation[] = [];
    mountReputation({ flags: [], sent });
    expect(await screen.findByTestId('venue-smart-reputation-off')).toBeInTheDocument();
    expect(sentAs(sent, 'VenueReputationSettings')).toHaveLength(0);
  });

  it('waits on a spinner while the flag list is still coming', () => {
    mountReputation({ answers: { PublicFeatureFlags: STAY_PENDING } });
    expect(screen.getByTestId('venue-smart-reputation-loading')).toBeInTheDocument();
  });

  it('reads the venue’s settings first, and offers Try again when they fail', async () => {
    let answer: ScriptedResult = serverError('INTERNAL', 'Settings are down');
    const sent: SentOperation[] = [];
    mountReputation({ sent, answers: { ...PENDING_SECTIONS, VenueReputationSettings: () => answer } });
    const alert = await screen.findByTestId('reputation-settings-error');
    expect(alert).toHaveTextContent('Settings are down');
    expect(sentAs(sent, 'VenueReputationSettings')).toEqual([{ venue_id: VENUE }]);
    answer = settingsAnswer();
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('reputation-overview')).toBeInTheDocument();
  });
});

describe('Reviews & ratings: the sections', () => {
  it('opens on Overview and keeps its own section when the host holds none', async () => {
    mountReputation({ answers: PENDING_SECTIONS });
    expect(await screen.findByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    for (const name of ['Google reviews', 'Approvals', 'Duncit feedback', 'Review QR', 'Settings']) expect(screen.getByRole('tab', { name })).toBeInTheDocument();
    expect(await screen.findByTestId('reputation-overview')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Approvals' }));
    expect(await screen.findByTestId('reputation-approvals')).toBeInTheDocument();
    expect(screen.getByRole('tabpanel', { name: 'Approvals' })).toBeInTheDocument();
  });

  it('opens on the section the host’s URL holds and hands a switch back to the host', async () => {
    const onChange = vi.fn();
    mountReputation({ answers: PENDING_SECTIONS, sectionTab: { value: 'settings', onChange } });
    expect(await screen.findByTestId('reputation-settings-form')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Duncit feedback' }));
    expect(onChange).toHaveBeenCalledWith('feedback');
  });

  it('falls back to Overview for a section the page does not have', async () => {
    mountReputation({ answers: PENDING_SECTIONS, sectionTab: { value: 'gone', onChange: vi.fn() } });
    expect(await screen.findByTestId('reputation-overview')).toBeInTheDocument();
  });
});

describe('Reviews & ratings: back from Google’s sign-in', () => {
  it.each([
    ['connected', null, 'Google is connected.'],
    ['cancelled', null, 'Google sign-in was cancelled.'],
    ['failed', 'Business Profile access was not granted.', 'Business Profile access was not granted.'],
    ['failed', null, 'Google could not be connected. Please try again.'],
  ])('says how it went (%s) and lets the host clear it', async (result, error, words) => {
    const onSeen = vi.fn();
    mountReputation({ answers: PENDING_SECTIONS, googleReturn: { result, error, onSeen } });
    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(onSeen).toHaveBeenCalledTimes(1);
  });

  it('clears an answer it does not know without saying anything', async () => {
    const onSeen = vi.fn();
    mountReputation({ answers: PENDING_SECTIONS, googleReturn: { result: 'maybe', error: null, onSeen } });
    await waitFor(() => expect(onSeen).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does nothing while the URL carries no answer', async () => {
    const onSeen = vi.fn();
    mountReputation({ answers: PENDING_SECTIONS, googleReturn: { result: null, error: null, onSeen } });
    expect(await screen.findByTestId('reputation-overview')).toBeInTheDocument();
    expect(onSeen).not.toHaveBeenCalled();
  });

  it('stays switched off for a venue without the flag, even on the way back from Google', async () => {
    const onSeen = vi.fn();
    mountReputation({ flags: [], googleReturn: { result: 'connected', error: null, onSeen } });
    expect(await screen.findByTestId('venue-smart-reputation-off')).toBeInTheDocument();
    expect(onSeen).not.toHaveBeenCalled();
  });
});
