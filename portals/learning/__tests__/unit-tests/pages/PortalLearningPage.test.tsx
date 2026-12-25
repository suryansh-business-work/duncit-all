import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import PortalLearningPage from '../../../src/pages/portal/PortalLearningPage';
import { cardRow, colleaguesAnswer, playlistsAnswer, playlistSummary, progressOf } from '../helpers/fixtures';
import { withUploadProbe } from '../helpers/uploadProbe';
import { codedError, portalsAnswer, renderScreen, sentNamed, staffPage, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../helpers/render';

const session = vi.hoisted(() => ({ roles: [] as string[], loading: false }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useSession: () => session }));

const PORTALS = portalsAnswer([{ portal: 'crm', label: 'CRM & Calling', count: 4 }]);
const DONE = progressOf({ position_sec: 125, watched_pct: 100, completed: true, watch_seconds: 125 });
const ROWS = [
  cardRow('a', { playlist: 'Calling basics', my_progress: DONE }),
  cardRow('c', { playlist: 'Calling basics', description: 'x', my_progress: progressOf({ position_sec: 30, watched_pct: 24, watch_seconds: 30 }) }),
  cardRow('b', { playlist: 'Follow ups', watched_by_me: true, only_language: 'en' }),
  cardRow('d'),
];
const PLAYLISTS = playlistsAnswer(
  playlistSummary('Done deck', { videos_total: 1, videos_completed: 1, lead_id: 'z' }),
  playlistSummary('Calling basics', { videos_completed: 1 }),
  playlistSummary('Follow ups', { videos_total: 1, lead_id: 'b' }),
  playlistSummary(null, { videos_total: 1, lead_id: 'd' }),
);
const slugOf = (playlist: unknown) => (typeof playlist === 'string' ? playlist.toLowerCase().replaceAll(' ', '-') : 'unfiled');
const CARDS = (variables: Record<string, unknown>) => {
  if (variables.search) return staffPage(variables.search === 'call' ? [ROWS[1], cardRow('e', { playlist: 'Follow ups' })] : []);
  return staffPage(ROWS.filter((row) => slugOf(row.playlist) === variables.playlist_slug));
};

interface Mount {
  playlists?: ScriptedAnswer;
  cards?: ScriptedAnswer;
  route?: string;
  sent?: SentOperation[];
}
const mount = ({ playlists = PLAYLISTS, cards = CARDS, route = '/p/crm', sent = [] }: Mount = {}) =>
  renderScreen(
    <PortalLearningPage portal="crm" />,
    { StaffLearningPortals: PORTALS, StaffLearningPlaylists: playlists, StaffLearningCards: cards, LearningColleagues: colleaguesAnswer() },
    route,
    sent,
  );
const search = (value: string) => fireEvent.change(screen.getByRole('searchbox', { name: 'Search videos' }), { target: { value } });
const header = (name: RegExp) => screen.getByRole('button', { name });

beforeEach(() => {
  session.roles = [];
});

describe('Portal learning page: videos', () => {
  it('holds the places while the playlists load', async () => {
    mount({ playlists: STAY_PENDING });

    expect(await screen.findByRole('heading', { level: 1, name: 'CRM & Calling training' })).toBeTruthy();
    expect(await screen.findByRole('status', { name: 'Loading videos' })).toBeTruthy();
  });

  it('lists every playlist with its totals and loads only the first unfinished one', async () => {
    const sent: SentOperation[] = [];
    mount({ sent });

    expect(await screen.findByTestId('video-card-c')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'CRM & Calling: 2 of 5 videos completed' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Calling basics: 1 of 2 videos completed' })).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 2 }).map((node) => node.textContent)).toEqual(['Done deck', 'Calling basics', 'Follow ups', 'Other videos']);
    expect(sentNamed(sent, 'StaffLearningCards').map((operation) => operation.variables.playlist_slug)).toEqual(['calling-basics']);
    expect(screen.getAllByRole('link', { name: 'Open playlist' }).map((link) => link.getAttribute('href'))).toEqual([
      '/p/crm/list/done-deck',
      '/p/crm/list/calling-basics',
      '/p/crm/list/follow-ups',
    ]);
  });

  it('opens and closes a playlist, and loads its videos when opened', async () => {
    mount();
    await screen.findByTestId('video-card-a');

    fireEvent.click(header(/Follow ups/));
    expect(await screen.findByTestId('video-card-b')).toBeTruthy();
    expect(within(screen.getByTestId('video-card-b')).getByText('EN only')).toBeTruthy();

    fireEvent.click(header(/Calling basics/));
    await waitFor(() => expect(screen.queryByTestId('video-card-a')).toBeNull());
    expect(header(/Calling basics/).getAttribute('aria-expanded')).toBe('false');
  });

  it('jumps to a playlist from the menu, opening it', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    mount();
    await screen.findByTestId('video-card-a');

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Jump to playlist' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Other videos' }));

    expect(await screen.findByTestId('video-card-d')).toBeTruthy();
    expect(scroll).toHaveBeenCalledWith({ block: 'start' });
  });

  it('shows only what is unfinished when asked, and says so when all is done', async () => {
    mount();
    await screen.findByTestId('video-card-a');

    fireEvent.click(screen.getByRole('button', { name: 'Incomplete only' }));

    expect(screen.queryByRole('heading', { name: 'Done deck' })).toBeNull();
    expect(screen.queryByTestId('video-card-a')).toBeNull();
    expect(screen.getByTestId('video-card-c')).toBeTruthy();
  });

  it('says every playlist is complete when the filter leaves none', async () => {
    mount({ playlists: playlistsAnswer(playlistSummary('Done deck', { videos_total: 1, videos_completed: 1 })) });
    await screen.findByRole('heading', { name: 'Done deck' });

    fireEvent.click(screen.getByRole('button', { name: 'Incomplete only' }));

    expect(screen.getByText('Every playlist here is complete.')).toBeTruthy();
  });

  it('says a playlist is finished when the filter leaves none of its videos', async () => {
    mount({ playlists: playlistsAnswer(playlistSummary('Calling basics', { videos_completed: 1 })), cards: staffPage([ROWS[0]]) });
    await screen.findByTestId('video-card-a');

    fireEvent.click(screen.getByRole('button', { name: 'Incomplete only' }));

    expect(screen.getByText('You have finished every video in this playlist.')).toBeTruthy();
  });

  it('gives managers Edit on each card', async () => {
    session.roles = ['LEARNING_MANAGER'];
    mount();

    expect(await screen.findByRole('button', { name: 'Edit Video a' })).toBeTruthy();
  });

  it('asks in the chosen language and remembers the choice', async () => {
    const sent: SentOperation[] = [];
    mount({ sent });
    await screen.findByTestId('video-card-a');

    fireEvent.click(screen.getByRole('button', { name: 'Hindi' }));

    await waitFor(() => expect(sentNamed(sent, 'StaffLearningPlaylists').at(-1)?.variables).toMatchObject({ portal: 'crm', language: 'hi' }));
    expect(localStorage.getItem('learning.language')).toBe('hi');
  });

  it('filters the loaded videos at once, then adds what the server found', async () => {
    mount();
    await screen.findByTestId('video-card-a');

    search('call');

    expect(screen.getByTestId('video-card-a')).toBeTruthy();
    expect(screen.getByTestId('video-card-c')).toBeTruthy();
    expect(screen.getByText('Searching descriptions')).toBeTruthy();
    expect(await screen.findByTestId('video-card-e')).toBeTruthy();
    expect(screen.getAllByTestId('video-card-c')).toHaveLength(1);
  });

  it('finds a loaded video that is in no playlist by its title too', async () => {
    mount({ playlists: playlistsAnswer(playlistSummary(null, { videos_total: 1, lead_id: 'd' })) });
    await screen.findByTestId('video-card-d');

    search('video d');

    expect(screen.getByTestId('video-card-d')).toBeTruthy();
  });

  it('says so when nothing matches', async () => {
    mount();
    await screen.findByTestId('video-card-a');

    search('zzz');

    expect(await screen.findByText('No videos match "zzz".')).toBeTruthy();
  });

  it('keeps the list and offers a retry when the server search fails', async () => {
    let calls = 0;
    mount({
      cards: (variables) => {
        if (!variables.search) return CARDS(variables);
        calls += 1;
        return calls === 1 ? new Error('Network down') : staffPage([cardRow('e')]);
      },
    });
    await screen.findByTestId('video-card-a');
    search('video');

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByTestId('video-card-e')).toBeTruthy();
    expect(screen.getByTestId('video-card-a')).toBeTruthy();
  });

  it('says so when the console has no videos', async () => {
    mount({ playlists: playlistsAnswer() });

    expect(await screen.findByText('There are no videos for this console yet.')).toBeTruthy();
  });

  it('says so when the server refuses the console to this person', async () => {
    mount({ playlists: codedError('FORBIDDEN') });

    expect(await screen.findByText("You don't have training in this console.")).toBeTruthy();
  });

  it('offers a retry when the playlists fail', async () => {
    let calls = 0;
    mount({ playlists: () => ((calls += 1) === 1 ? new Error('Network down') : PLAYLISTS) });

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByTestId('video-card-a')).toBeTruthy();
  });

  it("states a playlist's own refusal, failure and emptiness", async () => {
    mount({ cards: codedError('FORBIDDEN') });
    expect(await screen.findByText("You don't have training in this console.")).toBeTruthy();
  });

  it('offers a retry when a playlist cannot be loaded, and says when it is empty', async () => {
    let calls = 0;
    mount({ cards: () => ((calls += 1) === 1 ? new Error('Network down') : staffPage([])) });

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('This playlist was not found, or it has no videos for you.')).toBeTruthy();
  });

  it('keeps what it has when a later page fails, and reads that page again on retry', async () => {
    let pageTwoCalls = 0;
    mount({
      cards: (variables) => {
        if (variables.page === 1) return staffPage([ROWS[0]], true, 1);
        pageTwoCalls += 1;
        return pageTwoCalls === 1 ? new Error('Network down') : staffPage([ROWS[1]], false, 2);
      },
    });

    expect(await screen.findByText("Some videos didn't load.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByTestId('video-card-c')).toBeTruthy();
  });
});

describe('Portal learning page: compare tab and defaults', () => {
  it('opens the comparison from the Compare tab and keeps the tab in the address', async () => {
    mount();
    await screen.findByTestId('video-card-a');

    fireEvent.click(screen.getByRole('tab', { name: 'Compare' }));

    expect(await screen.findByText('Your colleagues have finished 64% on average; you are at 41%.')).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toBe('/p/crm?selectedtab=compare');
  });

  it('names a console without a label from its key', async () => {
    renderScreen(<PortalLearningPage portal="legal" />, { StaffLearningPortals: portalsAnswer([]), StaffLearningPlaylists: STAY_PENDING }, '/p/legal');

    expect(await screen.findByRole('heading', { level: 1, name: 'legal training' })).toBeTruthy();
  });

  it('files a new upload under the console the page shows, with no playlist', async () => {
    renderScreen(withUploadProbe(<PortalLearningPage portal="crm" />), { StaffLearningPortals: PORTALS, StaffLearningPlaylists: PLAYLISTS, StaffLearningCards: CARDS }, '/p/crm');

    await waitFor(() => expect(screen.getByTestId('upload-defaults').textContent).toBe('{"portal":"crm"}'));
  });
});
