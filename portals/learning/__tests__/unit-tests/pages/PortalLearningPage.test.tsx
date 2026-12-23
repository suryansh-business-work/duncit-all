import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import PortalLearningPage from '../../../src/pages/portal/PortalLearningPage';
import {
  portalsAnswer,
  renderScreen,
  sentNamed,
  staffPage,
  staffRow,
  type ScriptedAnswer,
  type SentOperation,
} from '../helpers/render';

const PORTALS = portalsAnswer([{ portal: 'crm', label: 'CRM & Calling', count: 4 }]);
const BASE: Record<string, ScriptedAnswer> = {
  StaffLearningPortals: PORTALS,
  LearningCaptions: { videoCaptions: [] },
  RecordLearningPlay: { recordTutorialPlay: { __typename: 'TutorialActivityResult', tutorial_id: 'x' } },
  MarkLearningWatched: { markTutorialWatched: { __typename: 'TutorialWatchResult', tutorial_id: 'x', watched: true } },
};

const ROWS = [
  staffRow('a', { playlist: 'Calling basics' }),
  staffRow('b', { playlist: 'Follow-ups' }),
  staffRow('c', { playlist: 'Calling basics' }),
  staffRow('d'),
];

const mount = (learnings: ScriptedAnswer, { portal = 'crm', route = `/learn/${portal}`, sent = [] as SentOperation[] } = {}) =>
  renderScreen(<PortalLearningPage portal={portal} />, { ...BASE, StaffLearnings: learnings }, route, sent);

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('A console’s training — header', () => {
  it("names the console from the server's label, asks for its videos and links back to the dashboard", async () => {
    const sent: SentOperation[] = [];
    mount(staffPage([staffRow('a')]), { sent });

    expect(await screen.findByRole('heading', { level: 1, name: 'CRM & Calling training' })).toBeTruthy();
    expect(sentNamed(sent, 'StaffLearnings')[0]?.variables).toEqual({ portal: 'crm', search: null, page: 1, page_size: 30 });

    fireEvent.click(screen.getByRole('link', { name: 'All training' }));
    expect(screen.getByTestId('location').textContent).toBe('/');
  });

  it("falls back to the console's shipped name when the server lists no label for it", async () => {
    mount(staffPage([staffRow('a')]), { portal: 'finance' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Finance training' })).toBeTruthy();
  });
});

describe('A console’s training — playlists', () => {
  it('draws a tab per playlist after "All videos", and a tab shows only its videos', async () => {
    mount(staffPage(ROWS));
    const strip = await screen.findByRole('tablist', { name: 'Playlists' });

    expect(within(strip).getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['All videos', 'Calling basics', 'Follow-ups']);
    expect(within(screen.getByRole('list', { name: 'Videos' })).getAllByRole('button')).toHaveLength(4);

    fireEvent.click(within(strip).getByRole('tab', { name: 'Calling basics' }));

    expect(screen.getByTestId('location').textContent).toBe('/learn/crm?playlist=p-calling-basics');
    const list = screen.getByRole('list', { name: 'Videos' });
    expect(within(list).getAllByRole('button').map((item) => within(item).getByText(/^Video/).textContent)).toEqual(['Video a', 'Video c']);
    expect(screen.getByTestId('learning-progress').textContent).toBe('0 done, 2 left');
    expect(screen.getByRole('tabpanel')).toBeTruthy();
  });

  it('opens the playlist a link names', async () => {
    mount(staffPage(ROWS), { route: '/learn/crm?playlist=p-follow-ups' });

    expect(await screen.findByRole('heading', { level: 2, name: 'Video b' })).toBeTruthy();
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Follow-ups');
  });

  it('shows no tabs when no video is filed in a playlist', async () => {
    mount(staffPage([staffRow('a'), staffRow('b')]));

    expect(await screen.findByRole('heading', { level: 2, name: 'Video a' })).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
  });

  it("shows the playing video's description and chapters", async () => {
    mount(staffPage([staffRow('a', { chapters: [{ __typename: 'TutorialChapter', start_sec: 65, title: 'Log the call' }] })]));

    expect(await screen.findByText('How a works')).toBeTruthy();
    const chapters = screen.getByRole('list', { name: 'Chapters' });
    expect(within(chapters).getByText('Log the call')).toBeTruthy();
    expect(within(chapters).getByText('1:05')).toBeTruthy();
  });

  it('adds the next page of this console under the list', async () => {
    const sent: SentOperation[] = [];
    mount((vars) => (vars.page === 2 ? staffPage([staffRow('z')], false, 2) : staffPage([staffRow('a')], true)), { sent });

    fireEvent.click(await screen.findByRole('button', { name: 'Show more videos' }));

    expect(await within(screen.getByRole('list', { name: 'Videos' })).findByText('Video z')).toBeTruthy();
    expect(sentNamed(sent, 'StaffLearnings').at(-1)?.variables).toEqual({ portal: 'crm', search: null, page: 2, page_size: 30 });
  });
});

describe('A console’s training — search and empty', () => {
  it('says the console has no videos yet', async () => {
    mount(staffPage([]));

    expect(await screen.findByText('There are no videos for this console yet.')).toBeTruthy();
  });

  it('asks the server once the typing stops, and says when nothing matches', async () => {
    const sent: SentOperation[] = [];
    mount((vars) => (vars.search ? staffPage([]) : staffPage([staffRow('a')])), { sent });
    await screen.findByRole('heading', { level: 2, name: 'Video a' });

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search videos' }), { target: { value: '  refund ' } });

    expect(await screen.findByText('No videos match "refund".')).toBeTruthy();
    await waitFor(() => expect(sentNamed(sent, 'StaffLearnings').at(-1)?.variables).toMatchObject({ portal: 'crm', search: 'refund', page: 1 }));
    expect(sentNamed(sent, 'StaffLearnings').filter((operation) => operation.variables.search === '  refund ')).toEqual([]);
  });
});
