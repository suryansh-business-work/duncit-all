import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { createTheme, ThemeProvider } from '@mui/material';
import WatchPage from '../../../src/pages/watch/WatchPage';
import { progressOf, watchRow } from '../helpers/fixtures';
import { withUploadProbe } from '../helpers/uploadProbe';
import { codedError, renderScreen, sentNamed, staffPage, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../helpers/render';

const session = vi.hoisted(() => ({ roles: [] as string[], loading: false }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useSession: () => session }));
vi.mock('@duncit/shell', async (importOriginal) => {
  const fakes = await import('../helpers/fakeShell');
  return {
    ...(await importOriginal<typeof import('@duncit/shell')>()),
    LearningWatch: fakes.FakeLearningWatch,
    LearningComments: fakes.FakeLearningComments,
    LearningAskAi: fakes.FakeLearningAskAi,
    LearningEngagementBar: fakes.FakeLearningEngagementBar,
  };
});

const ROWS = [
  watchRow('a', { description: 'Make your first call.', my_progress: progressOf({ position_sec: 5, watched_pct: 50, watch_seconds: 5 }) }),
  watchRow('b', { watched_by_me: true, view_count: 7, my_progress: progressOf({ completed: true }) }),
  watchRow('c', { playlist: 'Follow ups' }),
];

const mount = (answer: ScriptedAnswer = staffPage(ROWS), route = '/watch/a?p=crm', sent: SentOperation[] = [], id = 'a') =>
  renderScreen(<ThemeProvider theme={createTheme()}><WatchPage id={id} /></ThemeProvider>, { StaffLearnings: answer }, route, sent);

const originalMatchMedia = globalThis.matchMedia;
const matchMedia = (matches: boolean) => {
  globalThis.matchMedia = ((query: string) => ({ matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof globalThis.matchMedia;
};

beforeEach(() => {
  session.roles = [];
  matchMedia(false);
});

afterEach(() => {
  globalThis.matchMedia = originalMatchMedia;
});

describe('Watch page: the video', () => {
  it('asks for the console the address names and shows a skeleton while it loads', async () => {
    const sent: SentOperation[] = [];
    mount(STAY_PENDING, '/watch/a?p=crm', sent);

    expect(await screen.findByRole('status', { name: 'Loading the video' })).toBeTruthy();
    expect(sentNamed(sent, 'StaffLearnings')[0]?.variables).toMatchObject({ portal: 'crm', language: 'en', page: 1 });
  });

  it('opens the video the address names, with its title, where it is filed, its counts and its description', async () => {
    mount();

    expect(await screen.findByRole('heading', { level: 1, name: 'Video a' })).toBeTruthy();
    expect(screen.getByTestId('watch').getAttribute('data-current')).toBe('a');
    expect(screen.getByText('CRM · Calling basics')).toBeTruthy();
    expect(within(screen.getByTestId('below-slot')).getByLabelText('1200 views')).toBeTruthy();
    expect(screen.getByText('Make your first call.')).toBeTruthy();
    expect(screen.getByTestId('engagement').getAttribute('data-share')).toBe(`${globalThis.location.origin}/watch/a`);
  });

  it("copies the playlist's short link and a video's own full link from the playlist", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    mount();
    const aside = await screen.findByRole('complementary', { name: 'Calling basics' });

    fireEvent.click(within(aside).getAllByRole('button', { name: 'Copy link' })[0]);
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(`${globalThis.location.origin}/l/a`));

    fireEvent.click(within(within(aside).getByRole('group', { name: 'Video b' })).getByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(`${globalThis.location.origin}/watch/b`));
  });

  it('offers no playlist link for a video filed in no playlist', async () => {
    mount(staffPage([watchRow('a', { playlist: null })]));
    const aside = await screen.findByRole('complementary', { name: 'Other videos' });

    expect(within(aside).getAllByRole('button', { name: 'Copy link' })).toHaveLength(1);
    expect(screen.getByText('CRM')).toBeTruthy();
  });

  it('gives a manager Edit on the video', async () => {
    session.roles = ['LEARNING_MANAGER'];
    mount();

    expect(await screen.findByRole('button', { name: 'Edit Video a' })).toBeTruthy();
  });

  it('finds the video from its other-language recording too', async () => {
    mount(staffPage([watchRow('a', { language_versions: [{ __typename: 'TutorialLanguageVersion', id: 'a-hi', language: 'hi', title: 'वीडियो', description: 'कैसे', playlist: 'बुनियाद', video_url: 'https://cdn.test/a-hi.mp4', thumbnail_url: 'https://cdn.test/a-hi.jpg', duration_sec: 125, chapters: [], renditions: [] }] })]), '/watch/a-hi?p=crm', [], 'a-hi');

    expect(await screen.findByRole('heading', { level: 1, name: 'Video a' })).toBeTruthy();
  });

  it('starts where the link says, ignoring a start that is not a positive number', async () => {
    mount(undefined, '/watch/a?p=crm&t=61&list=custom');
    const watch = await screen.findByTestId('watch');
    expect(watch.getAttribute('data-start')).toBe('61');
    expect(watch.getAttribute('data-list')).toBe('custom');
  });

  it.each(['abc', '-5', '0'])('lets the player resume by itself when ?t=%s', async (raw) => {
    mount(undefined, `/watch/a?p=crm&t=${raw}`);

    expect((await screen.findByTestId('watch')).getAttribute('data-start')).toBe('undefined');
  });

  it('passes the playlist slug on when the address names none, and remembers a language change', async () => {
    mount();
    const watch = await screen.findByTestId('watch');
    expect(watch.getAttribute('data-list')).toBe('calling-basics');
    expect(watch.getAttribute('data-language')).toBe('en');

    fireEvent.click(screen.getByRole('button', { name: 'to-hi' }));

    await waitFor(() => expect(screen.getByTestId('watch').getAttribute('data-language')).toBe('hi'));
    expect(localStorage.getItem('learning.language')).toBe('hi');
  });

  it('goes to the next video inside the same playlist', async () => {
    mount();

    fireEvent.click(await screen.findByRole('button', { name: 'go-b' }));

    expect(screen.getByTestId('location').textContent).toBe('/watch/b?list=calling-basics&p=crm');
  });

  it('ticks the check mark in the playlist as soon as the player says a video is completed', async () => {
    mount();
    const sidebar = await screen.findByTestId('watch-sidebar-list');
    expect(within(sidebar).queryByTestId('sidebar-done-a')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'complete-a' }));

    expect(await within(sidebar).findByTestId('sidebar-done-a')).toBeTruthy();
  });
});

describe('Watch page: the language the player is switched to', () => {
  const hindi = (id: string, over: Record<string, unknown> = {}) => ({
    __typename: 'TutorialLanguageVersion',
    id: `${id}-hi`,
    language: 'hi',
    title: `वीडियो ${id}`,
    description: `${id} कैसे काम करता है`,
    playlist: 'कॉल की बुनियाद',
    video_url: `https://cdn.test/${id}-hi.mp4`,
    thumbnail_url: `https://cdn.test/${id}-hi.jpg`,
    duration_sec: 130,
    chapters: [],
    renditions: [],
    ...over,
  });
  const PAIRED = [watchRow('a', { pair_key: 'CRM-001', language_versions: [hindi('a')] }), watchRow('b', { pair_key: 'CRM-002', language_versions: [hindi('b')] })];

  it('changes the title, filing, description and playlist at once, and the video stays the same one', async () => {
    mount(staffPage(PAIRED));
    expect(await screen.findByRole('heading', { level: 1, name: 'Video a' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'to-hi' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'वीडियो a' })).toBeTruthy();
    expect(screen.getByText('a कैसे काम करता है')).toBeTruthy();
    expect(screen.getByText('CRM · कॉल की बुनियाद')).toBeTruthy();
    const aside = screen.getByRole('complementary', { name: 'कॉल की बुनियाद' });
    expect(within(aside).getByRole('group', { name: 'वीडियो b' })).toBeTruthy();
    expect(screen.getByTestId('watch').getAttribute('data-current')).toBe('a');
  });

  it('gives a manager Edit on the recording whose words are shown', async () => {
    session.roles = ['LEARNING_MANAGER'];
    localStorage.setItem('learning.language', 'hi');
    mount(staffPage(PAIRED));

    expect(await screen.findByRole('button', { name: 'Edit वीडियो a' })).toBeTruthy();
  });
});

describe('Watch page: the playlist', () => {
  it('shows only the playlist of this video in a sticky column, with progress, counts, check marks and the current video marked', async () => {
    mount();

    const column = await screen.findByTestId('side-slot');
    const aside = within(column).getByRole('complementary', { name: 'Calling basics' });
    const items = within(within(aside).getByTestId('watch-sidebar-list')).getAllByRole('link');
    expect(items.map((item) => item.getAttribute('href'))).toEqual(['/watch/a?list=calling-basics&p=crm', '/watch/b?list=calling-basics&p=crm']);
    expect(items[0]?.getAttribute('aria-current')).toBe('true');
    expect(items[1]?.getAttribute('aria-current')).toBeNull();
    expect(within(aside).getByText('Now playing')).toBeTruthy();
    expect(within(aside).getByTestId('sidebar-done-b')).toBeTruthy();
    expect(within(aside).getByLabelText('7 views')).toBeTruthy();
    expect(within(aside).getByRole('progressbar', { name: 'Calling basics: 1 of 2 videos completed' })).toBeTruthy();
    expect(within(aside).getByRole('link', { name: 'Calling basics' }).getAttribute('href')).toBe('/p/crm/list/calling-basics');
    expect(screen.getByTestId('sidebar-kind').textContent).toBe('column');
  });

  it('marks a video that was opened but not finished as started, and one in a single language', async () => {
    mount(staffPage([ROWS[0], watchRow('b', { watched_by_me: true, only_language: 'hi' })]));
    const aside = await screen.findByRole('complementary', { name: 'Calling basics' });

    expect(within(aside).getByText('Started')).toBeTruthy();
    expect(within(aside).getByText('HI only')).toBeTruthy();
    expect(within(aside).queryByTestId('sidebar-done-b')).toBeNull();
  });

  it("moves only the list's own scroll to the open video, never the page", async () => {
    const page = vi.fn();
    Element.prototype.scrollIntoView = page;
    // A 100px list whose rows are 80px tall: the open row (the second) sits below the fold.
    const sizes: [string, (node: HTMLElement) => number][] = [
      ['offsetTop', (node) => (node.textContent?.includes('Video b') ? 80 : 0)],
      ['offsetHeight', () => 80],
      ['clientHeight', () => 100],
    ];
    for (const [name, size] of sizes) {
      Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get() { return size(this as HTMLElement); } });
    }
    mount(undefined, '/watch/b?p=crm', [], 'b');

    const list = await screen.findByTestId('watch-sidebar-list');
    await waitFor(() => expect(list.scrollTop).toBe(60));
    expect(page).not.toHaveBeenCalled();
    for (const [name] of sizes) delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  });

  it('scrolls the list back up to a video above what it shows', async () => {
    const tops = vi.fn(() => 0);
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', { configurable: true, get: tops });
    const scrolled = vi.spyOn(Element.prototype, 'scrollTop', 'get').mockReturnValue(40);
    const set = vi.spyOn(Element.prototype, 'scrollTop', 'set');
    mount();

    await screen.findByTestId('watch-sidebar-list');
    await waitFor(() => expect(set).toHaveBeenCalledWith(0));
    scrolled.mockRestore();
    set.mockRestore();
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).offsetTop;
  });

  it('sticks level with the video, and stops sticking under the video in theater mode', async () => {
    mount();
    const aside = await screen.findByRole('complementary', { name: 'Calling basics' });
    expect(getComputedStyle(aside).position).toBe('sticky');
    // Sticky offsets count from inside the scroller's padding: anything above 0 sits below the video.
    expect(getComputedStyle(aside).top).toBe('0px');

    screen.getByTestId('side-slot').setAttribute('data-theater', 'true');

    expect(getComputedStyle(aside).position).toBe('static');
  });

  it('names a video filed in no playlist as other videos and links no playlist page', async () => {
    mount(staffPage([watchRow('a', { playlist: null })]));

    const aside = await screen.findByRole('complementary', { name: 'Other videos' });
    expect(within(aside).queryByRole('link', { name: 'Other videos' })).toBeNull();
  });

  it('becomes a tab under the player on a phone or tablet, with its own scroll', async () => {
    matchMedia(true);
    mount();

    expect(await screen.findByTestId('sidebar-kind')).toBeTruthy();
    expect(screen.getByTestId('sidebar-kind').textContent).toBe('none');
    expect(screen.queryByTestId('side-slot')).toBeNull();
    const tab = screen.getByRole('tab', { name: 'Playlist' });
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(within(screen.getByRole('tabpanel')).getByRole('complementary', { name: 'Calling basics' })).toBeTruthy();
  });
});

describe('Watch page: comments and Ask AI', () => {
  it('opens on the comments on a wide screen, where the playlist already has a column', async () => {
    mount();

    expect(await screen.findByRole('tab', { name: 'Comments' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Playlist' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Comments' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('comments').getAttribute('data-id')).toBe('a');
    expect(screen.getByTestId('comments').getAttribute('data-moderate')).toBe('false');
  });

  it('lets a Learning manager remove comments, and opens on the comment a link names', async () => {
    session.roles = ['LEARNING_MANAGER'];
    matchMedia(true);
    mount(undefined, '/watch/a?p=crm&c=c42');

    const comments = await screen.findByTestId('comments');
    expect(comments.getAttribute('data-moderate')).toBe('true');
    expect(comments.getAttribute('data-highlight')).toBe('c42');
  });

  it('asks the AI about this video, in the chosen language, and opens the source it names at that second', async () => {
    mount();
    fireEvent.click(await screen.findByRole('tab', { name: 'Ask AI' }));

    const ask = await screen.findByTestId('ask-ai');
    expect(ask.getAttribute('data-portal')).toBe('crm');
    expect(ask.getAttribute('data-id')).toBe('a');
    expect(ask.getAttribute('data-language')).toBe('en');
    expect(screen.queryByTestId('comments')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'open-source' }));
    expect(screen.getByTestId('location').textContent).toBe('/watch/b?t=42&list=calling-basics&p=crm');
  });

  it('opens a source with no time at the start of its video', async () => {
    mount();
    fireEvent.click(await screen.findByRole('tab', { name: 'Ask AI' }));

    fireEvent.click(await screen.findByRole('button', { name: 'open-source-no-time' }));

    expect(screen.getByTestId('location').textContent).toBe('/watch/b?list=calling-basics&p=crm');
  });
});

describe('Watch page: a video filed in no playlist', () => {
  it('opens another video without carrying a playlist in the address', async () => {
    mount(staffPage([watchRow('a', { playlist: null })]));

    fireEvent.click(await screen.findByRole('button', { name: 'go-b' }));

    expect(screen.getByTestId('location').textContent).toBe('/watch/b?p=crm');
  });
});

describe('Watch page: when there is no video to show', () => {
  it('says so when the video is not among the ones this person may watch', async () => {
    mount(staffPage([watchRow('c')]));

    expect(await screen.findByText('This video was not found, or you cannot watch it.')).toBeTruthy();
  });

  it('says so when the server refuses the console', async () => {
    mount(codedError('FORBIDDEN'));

    expect(await screen.findByText("You don't have training in this console.")).toBeTruthy();
  });

  it('offers a retry when loading fails, and opens the video once it works', async () => {
    let calls = 0;
    mount(() => {
      calls += 1;
      return calls === 1 ? new Error('Network down') : staffPage(ROWS);
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Video a' })).toBeTruthy();
  });

  it('keeps looking through every page of every console until it finds the video', async () => {
    const sent: SentOperation[] = [];
    mount((variables) => (variables.page === 1 ? staffPage([watchRow('c')], true, 1) : staffPage(ROWS, false, 2)), '/watch/a', sent);

    expect(await screen.findByRole('heading', { level: 1, name: 'Video a' })).toBeTruthy();
    expect(sentNamed(sent, 'StaffLearnings')[0]?.variables).toMatchObject({ portal: null });
    expect(screen.getByText('CRM · Calling basics')).toBeTruthy();
  });

  it('reports a later page that fails as an error while the video is still missing', async () => {
    mount((variables) => (variables.page === 1 ? staffPage([watchRow('c')], true, 1) : new Error('Network down')));

    expect(await screen.findByText("We couldn't load learnings.")).toBeTruthy();
  });
});

describe('Watch page: Add upload defaults and comment count', () => {
  const mountWithProbe = (rows: unknown[], id = 'a') => renderScreen(<ThemeProvider theme={createTheme()}>{withUploadProbe(<WatchPage id={id} />)}</ThemeProvider>, { StaffLearnings: staffPage(rows) }, `/watch/${id}?p=crm`);

  it('files a new upload under the console and the playlist of the video that is open', async () => {
    mountWithProbe(ROWS);

    await waitFor(() => expect(screen.getByTestId('upload-defaults').textContent).toBe('{"portal":"crm","playlist":"Calling basics"}'));
  });

  it('files it under the console alone for a video that sits in no playlist', async () => {
    mountWithProbe([watchRow('a', { playlist: null })]);

    await waitFor(() => expect(screen.getByTestId('upload-defaults').textContent).toBe('{"portal":"crm"}'));
  });

  it('hands the comments the same count the engagement bar shows, and repeats it nowhere', async () => {
    mountWithProbe([watchRow('a', { comment_count: 7 })]);

    expect((await screen.findByTestId('comments')).getAttribute('data-count')).toBe('7');
    expect(within(screen.getByTestId('below-slot')).queryByLabelText('7 comments')).toBeNull();
  });
});
