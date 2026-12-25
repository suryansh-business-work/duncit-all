import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import PlaylistPage from '../../../src/pages/portal/PlaylistPage';
import PlaylistLinkPage from '../../../src/pages/link/PlaylistLinkPage';
import { cardRow, playlistsAnswer, playlistSummary } from '../helpers/fixtures';
import { codedError, renderScreen, sentNamed, staffPage, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../helpers/render';
import { withUploadProbe } from '../helpers/uploadProbe';

const session = vi.hoisted(() => ({ roles: [] as string[], loading: false }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useSession: () => session }));

const PLAYLISTS = playlistsAnswer(playlistSummary('Calling basics'), playlistSummary(null, { lead_id: 'd' }));
const HINDI = playlistsAnswer(playlistSummary('कॉल', { slug: 'कॉल', lead_id: 'h' }));
const CARDS = staffPage([cardRow('a', { playlist: 'Calling basics' })]);
const link = (over: Record<string, unknown> = {}) => ({
  staffLearningLink: { __typename: 'StaffLearningLink', portal: 'crm', playlist: 'Calling basics', slug: 'calling-basics', tutorial_id: 'a', ...over },
});

const mount = (slug: string, playlists: ScriptedAnswer = PLAYLISTS, sent: SentOperation[] = []) =>
  renderScreen(<PlaylistPage portal="crm" slug={slug} />, { StaffLearningPlaylists: playlists, StaffLearningCards: CARDS }, `/p/crm/list/${encodeURIComponent(slug)}`, sent);
const MISSING = 'This playlist was not found, or it has no videos for you.';

beforeEach(() => {
  session.roles = [];
});

describe('Playlist page', () => {
  it('shows one playlist with its progress, videos, short link actions and a way back', async () => {
    mount('calling-basics');

    expect(await screen.findByRole('heading', { level: 1, name: 'Calling basics' })).toBeTruthy();
    expect(await screen.findByTestId('video-card-a')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Calling basics: 0 of 2 videos completed' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open playlist' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to CRM training' }).getAttribute('href')).toBe('/p/crm');
  });

  it('shows the videos filed in no playlist at the unfiled address', async () => {
    const sent: SentOperation[] = [];
    mount('unfiled', PLAYLISTS, sent);

    await waitFor(() => expect(sentNamed(sent, 'StaffLearningCards')[0]?.variables).toMatchObject({ playlist_slug: 'unfiled' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Playlist' })).toBeTruthy();
  });

  it('says at once when the playlist is not in this console, after trying the other language', async () => {
    const sent: SentOperation[] = [];
    mount('nope', (variables) => (variables.language === 'hi' ? HINDI : PLAYLISTS), sent);

    expect(await screen.findByText(MISSING)).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Back to CRM training' })).toHaveLength(2);
    expect(sentNamed(sent, 'StaffLearningPlaylists').map((operation) => operation.variables.language)).toEqual(['en', 'hi']);
    expect(sentNamed(sent, 'StaffLearningCards')).toHaveLength(0);
  });

  it("goes through the short link for a name written in the other language", async () => {
    mount('कॉल', (variables) => (variables.language === 'hi' ? HINDI : PLAYLISTS));

    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/l/h'));
  });

  it('states a refusal', async () => {
    mount('calling-basics', codedError('FORBIDDEN'));

    expect(await screen.findByText("You don't have training in this console.")).toBeTruthy();
  });

  it('offers a retry when the playlists fail, and gives managers Edit', async () => {
    session.roles = ['SUPER_ADMIN'];
    let calls = 0;
    mount('calling-basics', () => ((calls += 1) === 1 ? new Error('Network down') : PLAYLISTS));

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: 'Edit Video a' })).toBeTruthy();
  });

  it('asks again in the other language', async () => {
    const sent: SentOperation[] = [];
    mount('calling-basics', PLAYLISTS, sent);
    await screen.findByTestId('video-card-a');

    fireEvent.click(screen.getByRole('button', { name: 'Hindi' }));

    await waitFor(() => expect(sentNamed(sent, 'StaffLearningPlaylists').at(-1)?.variables).toMatchObject({ language: 'hi' }));
  });

  it('files a new upload under the console and the playlist the page shows', async () => {
    renderScreen(withUploadProbe(<PlaylistPage portal="crm" slug="calling-basics" />), { StaffLearningPlaylists: PLAYLISTS, StaffLearningCards: CARDS }, '/p/crm/list/calling-basics');

    await waitFor(() => expect(screen.getByTestId('upload-defaults').textContent).toBe('{"portal":"crm","playlist":"Calling basics"}'));
  });
});

describe('Short playlist link', () => {
  const open = (answer: ScriptedAnswer, sent: SentOperation[] = []) =>
    renderScreen(
      <Routes>
        <Route path="/l/:id" element={<PlaylistLinkPage id="a" />} />
        <Route path="*" element={null} />
      </Routes>,
      { StaffLearningLink: answer },
      '/l/a',
      sent,
    );
  const address = () => screen.getByTestId('location').textContent;

  it("goes to where the video's playlist lives today, in the viewer's language", async () => {
    const sent: SentOperation[] = [];
    open(link(), sent);

    await waitFor(() => expect(address()).toBe('/p/crm/list/calling-basics'));
    expect(sent[0]?.variables).toEqual({ tutorial_id: 'a', language: 'en' });
  });

  it('opens the video itself when it is in no playlist', async () => {
    open(link({ playlist: null, slug: null }));

    await waitFor(() => expect(address()).toBe('/watch/a?p=crm'));
  });

  it('says nothing while it is still asking', () => {
    open(STAY_PENDING);

    expect(screen.queryByText(MISSING)).toBeNull();
    expect(address()).toBe('/l/a');
  });

  it('says quickly when the link leads nowhere', async () => {
    open({ staffLearningLink: null });

    expect(await screen.findByText(MISSING)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'All training' }).getAttribute('href')).toBe('/');
  });
});
