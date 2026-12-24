import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import PortalLearningPage from '../../../src/pages/portal/PortalLearningPage';
import { cardRow, colleaguesAnswer, progressOf } from '../helpers/fixtures';
import { withUploadProbe } from '../helpers/uploadProbe';
import { codedError, portalsAnswer, renderScreen, sentNamed, staffPage, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../helpers/render';

const PORTALS = portalsAnswer([{ portal: 'crm', label: 'CRM & Calling', count: 4 }]);
const DONE = progressOf({ position_sec: 125, watched_pct: 100, completed: true, watch_seconds: 125 });
const ROWS = [
  cardRow('a', { playlist: 'Calling basics', my_progress: DONE }),
  cardRow('b', { playlist: 'Follow ups', watched_by_me: true }),
  cardRow('c', { playlist: 'Calling basics', my_progress: progressOf({ position_sec: 30, watched_pct: 24, watch_seconds: 30 }) }),
  cardRow('d'),
];

const mount = (cards: ScriptedAnswer, { route = '/p/crm', sent = [] as SentOperation[] } = {}) =>
  renderScreen(
    <PortalLearningPage portal="crm" />,
    { StaffLearningPortals: PORTALS, StaffLearningCards: cards, LearningColleagues: colleaguesAnswer() },
    route,
    sent,
  );

describe('Portal learning page: videos', () => {
  it("titles the console's training and holds the places while the videos load", async () => {
    mount(STAY_PENDING);

    expect(await screen.findByRole('heading', { level: 1, name: 'CRM & Calling training' })).toBeTruthy();
    expect(await screen.findByRole('status', { name: 'Loading videos' })).toBeTruthy();
  });

  it('shows a section per playlist with its progress, and the unfiled videos last', async () => {
    mount(staffPage(ROWS));

    const basics = (await screen.findByRole('list', { name: 'Calling basics' })).closest('.MuiCard-root') as HTMLElement;
    expect(within(basics).getByRole('progressbar', { name: 'Calling basics: 1 of 2 videos completed' })).toBeTruthy();
    expect(within(basics).getByText('1 of 2 done')).toBeTruthy();
    expect(within(basics).getByText('2 videos, 0.1 hr')).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Follow ups' })).toBeTruthy();
    const headings = screen.getAllByRole('heading', { level: 6 }).map((heading) => heading.textContent);
    expect(headings).toEqual(['Calling basics', 'Follow ups', 'Other videos']);
  });

  it('marks finished videos with a check, shows views, likes and comments, and links to the watch page', async () => {
    mount(staffPage(ROWS));

    const first = await screen.findByTestId('video-card-a');
    expect(within(first).getByTestId('video-done-a')).toBeTruthy();
    expect(within(first).getByLabelText('1200 views')).toBeTruthy();
    expect(within(first).getByLabelText('3 likes')).toBeTruthy();
    expect(within(first).getByLabelText('1 comment')).toBeTruthy();
    expect(within(first).getByRole('link', { name: /Video a/ }).getAttribute('href')).toBe('/watch/a?list=calling-basics&p=crm');
    expect(within(screen.getByTestId('video-card-c')).queryByTestId('video-done-c')).toBeNull();
    expect(within(screen.getByTestId('video-card-b')).getByTestId('video-done-b')).toBeTruthy();
  });

  it('shows the console bar over every video and offers each playlist as a page of its own', async () => {
    mount(staffPage(ROWS));

    expect(await screen.findByRole('progressbar', { name: 'CRM & Calling: 2 of 4 videos completed' })).toBeTruthy();
    const open = screen.getAllByRole('link', { name: 'Open playlist' });
    expect(open.map((link) => link.getAttribute('href'))).toEqual(['/p/crm/list/calling-basics', '/p/crm/list/follow-ups']);
    expect(screen.getByRole('button', { name: 'Copy the link to the playlist Calling basics' })).toBeTruthy();
  });

  it('asks for the unique videos in the chosen language and remembers the choice', async () => {
    const sent: SentOperation[] = [];
    mount(staffPage(ROWS), { sent });
    await screen.findByTestId('video-card-a');

    fireEvent.click(screen.getByRole('button', { name: 'Hindi' }));

    await waitFor(() => expect(sentNamed(sent, 'StaffLearningCards').at(-1)?.variables).toMatchObject({ portal: 'crm', language: 'hi', page: 1 }));
    expect(localStorage.getItem('learning.language')).toBe('hi');
  });

  it('searches the console after the person stops typing, and says so when nothing matches', async () => {
    const sent: SentOperation[] = [];
    mount((variables) => (variables.search ? staffPage([]) : staffPage(ROWS)), { sent });
    await screen.findByTestId('video-card-a');

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search videos' }), { target: { value: 'zzz' } });

    expect(await screen.findByText('No videos match "zzz".')).toBeTruthy();
    expect(sentNamed(sent, 'StaffLearningCards').at(-1)?.variables).toMatchObject({ search: 'zzz' });
  });

  it('says so when the console has no videos', async () => {
    mount(staffPage([]));

    expect(await screen.findByText('There are no videos for this console yet.')).toBeTruthy();
  });

  it('says so when the server refuses the console to this person', async () => {
    mount(codedError('FORBIDDEN'));

    expect(await screen.findByText("You don't have training in this console.")).toBeTruthy();
  });

  it('offers a retry when the first page fails, and shows the videos once it works', async () => {
    let calls = 0;
    mount(() => {
      calls += 1;
      return calls === 1 ? new Error('Network down') : staffPage(ROWS);
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByTestId('video-card-a')).toBeTruthy();
  });

  it('reads every page of a long console, one after another', async () => {
    const sent: SentOperation[] = [];
    mount((variables) => (variables.page === 1 ? staffPage([ROWS[0]], true, 1) : staffPage([ROWS[1]], false, 2)), { sent });

    expect(await screen.findByTestId('video-card-b')).toBeTruthy();
    expect(screen.getByTestId('video-card-a')).toBeTruthy();
    expect(sentNamed(sent, 'StaffLearningCards').map((operation) => operation.variables.page)).toEqual([1, 2]);
  });

  it('keeps what it has when a later page fails, and reads that page again on retry', async () => {
    let pageTwoCalls = 0;
    mount((variables) => {
      if (variables.page === 1) return staffPage([ROWS[0]], true, 1);
      pageTwoCalls += 1;
      return pageTwoCalls === 1 ? new Error('Network down') : staffPage([ROWS[1]], false, 2);
    });

    expect(await screen.findByText("Some videos didn't load.")).toBeTruthy();
    expect(screen.getByTestId('video-card-a')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByTestId('video-card-b')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("Some videos didn't load.")).toBeNull());
  });
});

describe('Portal learning page: compare tab', () => {
  it('opens the comparison with colleagues from the Compare tab and keeps the tab in the address', async () => {
    mount(staffPage(ROWS));
    await screen.findByTestId('video-card-a');

    fireEvent.click(screen.getByRole('tab', { name: 'Compare' }));

    expect(await screen.findByText('Your colleagues have finished 64% on average; you are at 41%.')).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toBe('/p/crm?selectedtab=compare');
    expect(screen.queryByTestId('video-card-a')).toBeNull();
  });

  it('opens straight on the Compare tab from a shared address', async () => {
    mount(staffPage(ROWS), { route: '/p/crm?selectedtab=compare' });

    expect(await screen.findByTestId('colleagues-panel')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Compare' }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('Portal learning page: a console without a label', () => {
  it('names it from its key', async () => {
    renderScreen(
      <PortalLearningPage portal="legal" />,
      { StaffLearningPortals: portalsAnswer([]), StaffLearningCards: STAY_PENDING },
      '/p/legal',
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'legal training' })).toBeTruthy();
  });
});

describe('Portal learning page: Add upload defaults', () => {
  it('files a new upload under the console the page shows, with no playlist', async () => {
    renderScreen(
      withUploadProbe(<PortalLearningPage portal="crm" />),
      { StaffLearningPortals: PORTALS, StaffLearningCards: staffPage(ROWS), LearningColleagues: colleaguesAnswer() },
      '/p/crm',
    );

    await waitFor(() => expect(screen.getByTestId('upload-defaults').textContent).toBe('{"portal":"crm"}'));
  });
});
