import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Link, Route } from 'react-router';
import { useState } from 'react';
import { renderWithProviders } from '../testkit';
import { answerQuery, mutationOf, queryOptions, resetApollo, setMutationBusy } from '../mocks/reel-apollo-mock';
import { makeAlert, makeAlertFeed } from '../mocks/alerts.mock';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notify: dialogsMock.notify }));
const uiMock = vi.hoisted(() => ({ ping: vi.fn() }));
vi.mock('@duncit/ui', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/ui')>()), playMessagePing: uiMock.ping }));
vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../mocks/reel-apollo-mock')).hooks,
}));
const userCtx = vi.hoisted(() => ({ user: { user_id: 'u1', roles: ['MARKETING_MANAGER'] } }));
vi.mock('@duncit/user-context', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/user-context')>()), useUserData: () => userCtx }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (value: string) => `fmt:${value}` }),
}));

import AlertBell from '../../src/components/alerts/AlertBell';
import { alertPath, alertPlace, alertText, alertTitle } from '../../src/components/alerts/copy';
import { MARKETING_ALERTS, MARK_MARKETING_ALERTS_SEEN, SAVE_MARKETING_ALERT_PREFS, type MarketingAlert, type MarketingAlertFeed } from '../../src/components/alerts/queries';

/** The bell on a page, and a button that has it read its alerts again as a poll would. */
function Page() {
  const [, setRead] = useState(0);
  return (
    <>
      <button type="button" onClick={() => setRead((count) => count + 1)}>
        poll
      </button>
      <Link to="/dms/instagram?chat=dm1">to the chat</Link>
      <AlertBell />
    </>
  );
}

const answer = (feed?: MarketingAlertFeed, error?: Error) => answerQuery(MARKETING_ALERTS, { data: feed && { marketingAlerts: feed }, error });
const renderBell = (path = '/') =>
  renderWithProviders(<></>, { initialEntries: [path], routes: <Route path="*" element={<Page />} /> });
const poll = (feed: MarketingAlertFeed) => {
  answer(feed);
  fireEvent.click(screen.getByRole('button', { name: 'poll', hidden: true }));
};
const bell = () => screen.getByTestId('alert-bell');
const hideTab = (hidden: boolean) => Object.defineProperty(document, 'visibilityState', { value: hidden ? 'hidden' : 'visible', configurable: true });

beforeEach(() => {
  resetApollo();
  vi.clearAllMocks();
  localStorage.clear();
  userCtx.user.roles = ['MARKETING_MANAGER'];
});
afterEach(() => {
  hideTab(false);
  vi.restoreAllMocks();
});

describe('the bell', () => {
  it('counts what is new and says so to a screen reader; none is no count', () => {
    answer(makeAlertFeed([makeAlert(), makeAlert({ id: 'b', kind: 'COMMENT' }), makeAlert({ id: 'c', unread: false })]));
    renderBell();
    expect(bell()).toHaveAccessibleName('Notifications, 2 new');
    expect(bell()).toHaveTextContent('2');
    poll(makeAlertFeed([makeAlert({ unread: false })]));
    expect(bell()).toHaveAccessibleName('Notifications');
  });

  it('goes on reading while the tab is in the background', () => {
    answer(makeAlertFeed([]));
    renderBell();
    const options = queryOptions.get(MARKETING_ALERTS) as { pollInterval?: number; skipPollAttempt?: unknown };
    expect(options.pollInterval).toBe(15_000);
    expect(options.skipPollAttempt).toBeUndefined();
  });

  it('opens what happened, marks it read up to the newest, and still shows which were new', async () => {
    const refetch = answer(makeAlertFeed([makeAlert(), makeAlert({ id: 'old', at: '2026-11-30T08:00:00.000Z', unread: false, who: '', text: '' })]));
    renderBell();
    fireEvent.click(bell());
    const panel = screen.getByRole('dialog', { name: 'Notifications' });
    await waitFor(() => expect(mutationOf(MARK_MARKETING_ALERTS_SEEN)).toHaveBeenCalledWith({ variables: { up_to: '2026-12-01T08:00:00.000Z' } }));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    const rows = within(panel).getAllByTestId('alert-dm');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Message from Asha K');
    expect(rows[0]).toHaveTextContent('Is Sunday open?');
    expect(rows[0]).toHaveTextContent('Instagram · Duncit IG · fmt:2026-12-01T08:00:00.000Z');
    expect(rows[1]).toHaveTextContent('Message from someone');
    expect(rows[1]).toHaveTextContent('Sent a file');
    poll(makeAlertFeed([makeAlert({ unread: false }), makeAlert({ id: 'old', unread: false })]));
    expect(within(panel).getAllByText('New')).toHaveLength(1);
  });

  it('leaves the server alone when there is nothing new to mark', () => {
    answer(makeAlertFeed([]));
    renderBell();
    fireEvent.click(bell());
    expect(screen.getByText('Nothing new in the last 7 days.')).toBeInTheDocument();
    expect(mutationOf(MARK_MARKETING_ALERTS_SEEN)).not.toHaveBeenCalled();
  });

  it('opens the event’s page from its row and closes', async () => {
    answer(makeAlertFeed());
    renderBell();
    fireEvent.click(bell());
    const row = screen.getByTestId('alert-dm');
    expect(row).toHaveAttribute('href', '/dms/instagram?chat=dm1');
    fireEvent.click(row);
    await waitFor(() => expect(screen.queryByTestId('alert-panel')).not.toBeInTheDocument());
  });

  it('closes on Escape', async () => {
    answer(makeAlertFeed([]));
    renderBell();
    fireEvent.click(bell());
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Notifications' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('alert-panel')).not.toBeInTheDocument());
  });

  it('shows it is loading, and says when the alerts cannot be read', () => {
    renderBell();
    fireEvent.click(bell());
    expect(screen.getByLabelText('Loading notifications')).toBeInTheDocument();
    answer(undefined, new Error('Access Denied'));
    fireEvent.click(screen.getByRole('button', { name: 'poll', hidden: true }));
    expect(screen.getByText('Access Denied')).toBeInTheDocument();
    expect(screen.queryByLabelText('Loading notifications')).not.toBeInTheDocument();
  });

  it('says when marking them read fails', async () => {
    answer(makeAlertFeed());
    mutationOf(MARK_MARKETING_ALERTS_SEEN).mockRejectedValue(new Error('offline'));
    renderBell();
    fireEvent.click(bell());
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('offline', 'error'));
  });
});

describe('an arrival', () => {
  const second = makeAlert({ id: 'DM:m2', ref_id: 'dm2', who: 'Ravi', text: 'Hello' });

  it('rings once and says who wrote, but not for what was there when the console opened', () => {
    answer(makeAlertFeed());
    renderBell();
    expect(uiMock.ping).not.toHaveBeenCalled();
    poll(makeAlertFeed([second, makeAlert()]));
    expect(uiMock.ping).toHaveBeenCalledTimes(1);
    expect(dialogsMock.notify).toHaveBeenCalledWith('Message from Ravi: Hello', 'info');
    poll(makeAlertFeed([second, makeAlert()]));
    expect(uiMock.ping).toHaveBeenCalledTimes(1);
  });

  it('says how many when several came at once, and only the title where there are no words', () => {
    answer(makeAlertFeed([]));
    renderBell();
    poll(makeAlertFeed([second, makeAlert({ id: 'c', kind: 'COMMENT' })]));
    expect(dialogsMock.notify).toHaveBeenLastCalledWith('2 new notifications', 'info');
    poll(makeAlertFeed([makeAlert({ id: 'p', kind: 'POST_PUBLISHED', text: '' }), second, makeAlert({ id: 'c', kind: 'COMMENT' })]));
    expect(dialogsMock.notify).toHaveBeenLastCalledWith('A post was published', 'info');
    expect(uiMock.ping).toHaveBeenCalledTimes(2);
  });

  it('is silent while muted, and still says so', () => {
    answer(makeAlertFeed([], { muted: true }));
    renderBell();
    poll(makeAlertFeed([second], { muted: true }));
    expect(uiMock.ping).not.toHaveBeenCalled();
    expect(dialogsMock.notify).toHaveBeenCalledTimes(1);
  });

  it('is told by the chat itself while that chat is on screen, and by the bell once the tab is hidden', () => {
    answer(makeAlertFeed([]));
    renderBell('/dms/instagram?chat=dm1');
    poll(makeAlertFeed([makeAlert()]));
    expect(uiMock.ping).not.toHaveBeenCalled();
    hideTab(true);
    poll(makeAlertFeed([makeAlert({ id: 'DM:m3' }), makeAlert()]));
    expect(uiMock.ping).toHaveBeenCalledTimes(1);
  });

  it('is not what was already read, nor what a newly chosen kind brings in', () => {
    answer(makeAlertFeed([], { off_kinds: ['COMMENT'] }));
    renderBell();
    poll(makeAlertFeed([makeAlert({ unread: false })], { off_kinds: ['COMMENT'] }));
    poll(makeAlertFeed([makeAlert({ id: 'c', kind: 'COMMENT' }), makeAlert({ unread: false })]));
    expect(uiMock.ping).not.toHaveBeenCalled();
    poll(makeAlertFeed([second, makeAlert({ id: 'c', kind: 'COMMENT' })]));
    expect(uiMock.ping).toHaveBeenCalledTimes(1);
  });

  it('rings in one tab only, and in every tab when the browser keeps no storage', () => {
    localStorage.setItem('duncit.marketing.alerts.rung', 'DM:m2');
    answer(makeAlertFeed([]));
    renderBell();
    poll(makeAlertFeed([second]));
    expect(uiMock.ping).not.toHaveBeenCalled();
    expect(dialogsMock.notify).toHaveBeenCalledTimes(1);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    poll(makeAlertFeed([makeAlert({ id: 'DM:m9' }), second]));
    expect(uiMock.ping).toHaveBeenCalledTimes(1);
  });
});

describe('the sound', () => {
  const openSound = () => {
    fireEvent.click(bell());
    fireEvent.click(screen.getByTestId('alert-sound'));
  };

  it.each([
    ['Mute for 1 hour', 'HOUR'],
    ['Mute for 8 hours', 'EIGHT_HOURS'],
    ['Mute until I unmute', 'ALWAYS'],
  ])('%s', async (name, mute) => {
    const refetch = answer(makeAlertFeed([]));
    renderBell();
    openSound();
    expect(screen.queryByRole('menuitem', { name: 'Unmute' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name }));
    await waitFor(() => expect(mutationOf(SAVE_MARKETING_ALERT_PREFS)).toHaveBeenCalledWith({ variables: { input: { mute } } }));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('says until when it is muted, shows it on the bell, and comes back', async () => {
    answer(makeAlertFeed([], { muted: true, muted_until: '2026-12-01T12:00:00.000Z' }));
    renderBell();
    expect(within(bell()).getByTestId('NotificationsOffIcon')).toBeInTheDocument();
    openSound();
    expect(screen.getByTestId('alert-sound')).toHaveAccessibleName('Muted until fmt:2026-12-01T12:00:00.000Z');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Unmute' }));
    await waitFor(() => expect(mutationOf(SAVE_MARKETING_ALERT_PREFS)).toHaveBeenCalledWith({ variables: { input: { mute: 'OFF' } } }));
  });

  it('is named when it is muted for good or on, and can be heard', () => {
    answer(makeAlertFeed([], { muted: true }));
    renderBell();
    openSound();
    expect(screen.getByTestId('alert-sound')).toHaveAccessibleName('Muted');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Play the sound' }));
    expect(uiMock.ping).toHaveBeenCalledTimes(1);
    poll(makeAlertFeed([]));
    expect(screen.getByTestId('alert-sound')).toHaveAccessibleName('Sound is on');
  });

  it('cannot be changed twice at once, and closes without a choice', async () => {
    answer(makeAlertFeed([]));
    renderBell();
    openSound();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    act(() => setMutationBusy(SAVE_MARKETING_ALERT_PREFS, true));
    poll(makeAlertFeed([]));
    expect(screen.getByTestId('alert-sound')).toBeDisabled();
  });
});

describe('what it tells of', () => {
  const openKinds = () => {
    fireEvent.click(bell());
    fireEvent.click(screen.getByTestId('alert-kinds'));
  };

  it('keeps each tick as it is made', async () => {
    answer(makeAlertFeed([], { off_kinds: ['POST_PUBLISHED'] }));
    renderBell();
    openKinds();
    expect(screen.getByTestId('alert-kind-post_published')).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(screen.getByTestId('alert-kind-comment'));
    await waitFor(() => expect(mutationOf(SAVE_MARKETING_ALERT_PREFS)).toHaveBeenCalledWith({ variables: { input: { off_kinds: ['POST_PUBLISHED', 'COMMENT'] } } }));
    fireEvent.click(screen.getByTestId('alert-kind-post_published'));
    await waitFor(() => expect(mutationOf(SAVE_MARKETING_ALERT_PREFS)).toHaveBeenLastCalledWith({ variables: { input: { off_kinds: [] } } }));
  });

  it('offers what waits for a manager only to a manager', async () => {
    answer(makeAlertFeed([]));
    renderBell();
    openKinds();
    expect(screen.getByTestId('alert-kind-approval')).toBeInTheDocument();
    expect(screen.getAllByRole('menuitemcheckbox')).toHaveLength(9);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    userCtx.user.roles = ['MARKETING_EDITOR'];
    fireEvent.click(screen.getByTestId('alert-kinds'));
    expect(screen.getAllByRole('menuitemcheckbox')).toHaveLength(7);
    expect(screen.queryByTestId('alert-kind-ad_request')).not.toBeInTheDocument();
  });
});

describe('an event’s copy', () => {
  const t = (key: string, options?: { vars?: Record<string, unknown> }) => `${key}${options?.vars ? JSON.stringify(options.vars) : ''}`;
  const of = (over: Partial<MarketingAlert>) => makeAlert(over);

  it.each([
    ['DM', '/dms/instagram?chat=r1'],
    ['AI_HANDOVER', '/dms/instagram?chat=r1'],
    ['COMMENT', '/dms/comments'],
    ['APPROVAL', '/approvals'],
    ['POST_FAILED', '/publish/calendar'],
    ['POST_PUBLISHED', '/publish/calendar'],
    ['POST_DELETED', '/campaigns/social/instagram/r1'],
    ['ACCOUNT_TROUBLE', '/settings/social-accounts'],
    ['AD_REQUEST', '/ads-approvals'],
  ] as const)('%s is dealt with on %s', (kind, path) => {
    expect(alertPath(of({ kind, ref_id: 'r1' }))).toBe(path);
  });

  it('opens every chat, or the calendar, when the network is not known', () => {
    expect(alertPath(of({ kind: 'DM', platform: null }))).toBe('/dms');
    expect(alertPath(of({ kind: 'POST_DELETED', platform: null }))).toBe('/publish/calendar');
  });

  it('says why the AI stopped, and nothing for a reason it does not know', () => {
    expect(alertText(of({ kind: 'AI_HANDOVER', text: 'HUMAN_ASKED' }), t)).toBe('marketing.chats.pauseHuman');
    expect(alertText(of({ kind: 'AI_HANDOVER', text: 'NEW_REASON' }), t)).toBe('');
    expect(alertText(of({ kind: 'COMMENT', text: '' }), t)).toBe('');
  });

  it('names the network alone where there is no account, and nothing where there is neither', () => {
    expect(alertPlace(of({ account_name: '' }), t)).toBe('marketing.social.platformInstagram');
    expect(alertPlace(of({ account_name: '', platform: null }), t)).toBe('');
    expect(alertTitle(of({ kind: 'POST_DELETED' }), t)).toContain('marketing.social.platformInstagram');
  });
});
