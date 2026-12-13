import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, useLocation } from 'react-router';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { CAPTION_MAX_CUES } from '@duncit/utils';
import CaptionsTab from '../../src/pages/website/apps/captions/CaptionsTab';
import { APP_PAGES, APP_TUTORIALS_TABLE, REGENERATE_VIDEO_CAPTIONS, SAVE_VIDEO_CAPTIONS, VIDEO_CAPTIONS } from '../../src/pages/website/apps/queries';
import { renderWithProviders } from '../testkit';
import { en } from '../en';
import { answerQuery, mutationOf, queryOptions, resetApollo, setMutationBusy } from '../hooks-mock';
import { makeAppPage, makeAppTutorial, makeCaptionTrack } from '../mocks/apps.mock';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../hooks-mock')).hooks,
}));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.search}</p>;
}

const PROMO = 'https://ik.imagekit.io/duncit/promo.mp4';
const answerVideos = (promo = PROMO, rows = [makeAppTutorial()]) => {
  answerQuery(APP_PAGES, { data: { appPages: [makeAppPage({ promo_video_url: promo, promo_duration_sec: promo ? 30 : 0 })] } });
  answerQuery(APP_TUTORIALS_TABLE, { data: { tutorialsTable: { __typename: 'TutorialPage', total: rows.length, rows } } });
};

const mount = (search = '') =>
  renderWithProviders(<></>, {
    initialEntries: [`/apps/venue${search}`],
    routes: <Route path="/apps/venue" element={<><CaptionsTab appId="venue" /><Where /></>} />,
  });

const textOf = (n: number) => screen.getByRole('group', { name: en('websiteApp.apps.captions.line', { n }) });
const field = (n: number, key: 'start' | 'end' | 'text') => within(textOf(n)).getByLabelText(en(`websiteApp.apps.captions.${key}`));
const save = () => fireEvent.click(screen.getByTestId('caption-cues-save'));
const importFile = (text: string) => fireEvent.change(screen.getByTestId('vtt-file'), { target: { files: [new File([text], 'subs.vtt', { type: 'text/vtt' })] } });

beforeEach(() => {
  resetApollo();
  vi.mocked(notifySuccess).mockClear();
  vi.mocked(notifyError).mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CaptionsTab', () => {
  it("opens on the promo video's English lines with where the track stands", () => {
    answerVideos();
    answerQuery(VIDEO_CAPTIONS, { data: { videoCaptions: [makeCaptionTrack()] } });
    mount();
    expect(screen.getByRole('combobox', { name: en('websiteApp.apps.captions.video') })).toHaveTextContent(en('websiteApp.apps.captions.promoVideo'));
    expect(queryOptions.get(VIDEO_CAPTIONS)?.variables).toEqual({ owner_kind: 'APP_PROMO', owner_id: 'venue' });
    expect(screen.getByRole('tab', { name: 'English', selected: true })).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.apps.captions.statusREADY'))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.apps.captions.sourceAUTO'))).toBeInTheDocument();
    expect(field(1, 'text')).toHaveValue('Welcome to Duncit Venue');
    expect(field(2, 'start')).toHaveValue(1500);
    expect(screen.getByLabelText(en('websiteApp.apps.captions.preview'))).toHaveAttribute('src', expect.stringContaining('promo.mp4'));
  });

  it('switches to a Learning video through the address', async () => {
    answerVideos();
    answerQuery(VIDEO_CAPTIONS, { data: { videoCaptions: [] } });
    mount();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: en('websiteApp.apps.captions.video') }));
    fireEvent.click(await screen.findByRole('option', { name: 'Add your first space' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('?video=t1'));
    expect(queryOptions.get(VIDEO_CAPTIONS)?.variables).toEqual({ owner_kind: 'TUTORIAL', owner_id: 't1' });
    expect(screen.getByText(en('websiteApp.apps.captions.statusNONE'))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.apps.captions.noCues'))).toBeInTheDocument();
  });

  it('lists only Learning videos when there is no promo, and says when there is nothing to caption', () => {
    answerVideos('', [makeAppTutorial()]);
    const first = mount('?video=missing');
    expect(screen.getByRole('combobox', { name: en('websiteApp.apps.captions.video') })).toHaveTextContent('Add your first space');
    first.unmount();
    answerVideos('', []);
    mount();
    expect(screen.getByText(en('websiteApp.apps.captions.noVideos'))).toBeInTheDocument();
  });

  it('shows the loading and the failure of the video list and of the tracks', () => {
    answerQuery(APP_PAGES, { loading: true });
    answerQuery(APP_TUTORIALS_TABLE, { loading: true });
    const first = mount();
    expect(screen.getByRole('status')).toBeInTheDocument();
    first.unmount();
    answerQuery(APP_PAGES, { error: new Error('down') });
    answerQuery(APP_TUTORIALS_TABLE, { data: { tutorialsTable: { __typename: 'TutorialPage', total: 0, rows: [] } } });
    const second = mount();
    expect(screen.getByText(en('websiteApp.apps.captions.loadFailed'))).toBeInTheDocument();
    second.unmount();
    answerQuery(APP_PAGES, { data: { appPages: [] } });
    answerQuery(APP_TUTORIALS_TABLE, { error: new Error('down') });
    const third = mount();
    expect(screen.getByText(en('websiteApp.apps.captions.loadFailed'))).toBeInTheDocument();
    third.unmount();
    answerQuery(APP_PAGES, { data: { appPages: [] } });
    answerQuery(APP_TUTORIALS_TABLE, { loading: true });
    const waiting = mount();
    expect(screen.getByRole('status')).toBeInTheDocument();
    waiting.unmount();
    answerVideos();
    answerQuery(VIDEO_CAPTIONS, { loading: true });
    const fourth = mount();
    expect(screen.getByRole('status')).toBeInTheDocument();
    fourth.unmount();
    answerQuery(VIDEO_CAPTIONS, { error: new Error('down') });
    mount();
    expect(screen.getByText(en('websiteApp.apps.captions.loadFailed'))).toBeInTheDocument();
  });

  it('edits, adds and removes lines on the Hindi tab, then saves them', async () => {
    answerVideos();
    answerQuery(VIDEO_CAPTIONS, { data: { videoCaptions: [makeCaptionTrack(), makeCaptionTrack({ language: 'hi', source: 'EDITED', cues: [] })] } });
    mount();
    fireEvent.click(screen.getByRole('tab', { name: 'Hindi' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('lang=hi'));
    expect(screen.getByText(en('websiteApp.apps.captions.sourceEDITED'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.apps.captions.addCue') }));
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.apps.captions.addCue') }));
    expect(field(2, 'start')).toHaveValue(2000);
    expect(field(2, 'end')).toHaveValue(4000);
    fireEvent.change(field(1, 'text'), { target: { value: 'Namaste' } });
    fireEvent.change(field(2, 'text'), { target: { value: 'Dobara' } });
    fireEvent.change(field(2, 'end'), { target: { value: '4500' } });
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.apps.captions.removeCue', { n: 1 }) }));
    save();
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('websiteApp.apps.captions.saved')));
    expect(mutationOf(SAVE_VIDEO_CAPTIONS)).toHaveBeenCalledWith({
      variables: { owner_kind: 'APP_PROMO', owner_id: 'venue', language: 'hi', cues: [{ start_ms: 2000, end_ms: 4500, text: 'Dobara' }] },
    });
  });

  it('refuses lines that are empty, end before they start or overlap, and shows a server refusal', async () => {
    answerVideos();
    answerQuery(VIDEO_CAPTIONS, { data: { videoCaptions: [makeCaptionTrack()] } });
    mount();
    fireEvent.change(field(1, 'start'), { target: { value: '' } });
    fireEvent.change(field(1, 'text'), { target: { value: ' ' } });
    save();
    expect(await screen.findByText(en('websiteApp.apps.captions.startInvalid'))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.apps.captions.textRequired'))).toBeInTheDocument();
    fireEvent.change(field(1, 'start'), { target: { value: '2000' } });
    fireEvent.change(field(1, 'text'), { target: { value: 'Hello' } });
    save();
    expect(await screen.findByText(en('websiteApp.apps.captions.endAfterStart'))).toBeInTheDocument();
    fireEvent.change(field(1, 'start'), { target: { value: '0' } });
    fireEvent.change(field(1, 'end'), { target: { value: '1600' } });
    save();
    expect(await screen.findByText(en('websiteApp.apps.captions.overlap'))).toBeInTheDocument();
    fireEvent.change(field(1, 'end'), { target: { value: '4000' } });
    fireEvent.change(field(1, 'start'), { target: { value: '3000' } });
    save();
    expect(await screen.findByText(en('websiteApp.apps.captions.outOfOrder'))).toBeInTheDocument();
    expect(mutationOf(SAVE_VIDEO_CAPTIONS)).not.toHaveBeenCalled();
    fireEvent.change(field(1, 'start'), { target: { value: '0' } });
    fireEvent.change(field(1, 'end'), { target: { value: '1500' } });
    mutationOf(SAVE_VIDEO_CAPTIONS).mockRejectedValueOnce(new Error('Server busy'));
    save();
    expect(await screen.findByText('Server busy')).toBeInTheDocument();
  });

  it('shows why a track failed and a save under way', () => {
    answerVideos();
    answerQuery(VIDEO_CAPTIONS, { data: { videoCaptions: [makeCaptionTrack({ status: 'FAILED', error: 'No speech found', cues: [] })] } });
    setMutationBusy(SAVE_VIDEO_CAPTIONS, true);
    const first = mount();
    expect(screen.getByText(en('websiteApp.apps.captions.failedReason', { error: 'No speech found' }))).toBeInTheDocument();
    expect(screen.getByTestId('caption-cues-save')).toBeDisabled();
    first.unmount();
    answerQuery(VIDEO_CAPTIONS, { data: { videoCaptions: [makeCaptionTrack({ status: 'FAILED', error: null, cues: [] })] } });
    mount();
    expect(screen.getByText(en('websiteApp.apps.captions.statusFAILED'))).toBeInTheDocument();
    expect(screen.queryByText(/^Why it failed/)).toBeNull();
  });

  it('imports lines from a .vtt file, and refuses an empty or oversized one', async () => {
    answerVideos();
    answerQuery(VIDEO_CAPTIONS, { data: { videoCaptions: [makeCaptionTrack()] } });
    mount();
    importFile('WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nFrom a file\n');
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('websiteApp.apps.captions.imported', { count: 1 })));
    expect(field(1, 'text')).toHaveValue('From a file');
    expect(field(1, 'start')).toHaveValue(1000);
    importFile('not subtitles');
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en('websiteApp.apps.captions.importEmpty')));
    const many = Array.from({ length: CAPTION_MAX_CUES + 1 }, (_, i) => `00:00:${String(i % 60).padStart(2, '0')}.000 --> 00:00:${String(i % 60).padStart(2, '0')}.500\nLine ${i}`);
    importFile(`WEBVTT\n\n${many.join('\n\n')}\n`);
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en('websiteApp.apps.captions.tooMany', { max: CAPTION_MAX_CUES })));
    fireEvent.change(screen.getByTestId('vtt-file'), { target: { files: [] } });
    expect(field(1, 'text')).toHaveValue('From a file');
  });

  it('opens the file chooser and exports the lines as a .vtt file named after the video', () => {
    answerVideos();
    answerQuery(VIDEO_CAPTIONS, { data: { videoCaptions: [makeCaptionTrack()] } });
    const createObjectURL = vi.fn(() => 'blob:subs');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const clicks: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this);
    });
    const chooser = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    mount();
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.apps.captions.importVtt') }));
    expect(chooser).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.apps.captions.exportVtt') }));
    expect(clicks[0].download).toBe('venue-en.vtt');
    expect(clicks[0].href).toBe('blob:subs');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:subs');
  });

  it('plays the edited line over the preview at its time', () => {
    answerVideos();
    answerQuery(VIDEO_CAPTIONS, { data: { videoCaptions: [makeCaptionTrack()] } });
    mount();
    const video = screen.getByLabelText(en('websiteApp.apps.captions.preview')) as HTMLVideoElement;
    // The same lines ride along as a real (off-by-default) captions track.
    const track = video.querySelector('track');
    expect(track?.getAttribute('kind')).toBe('captions');
    expect(decodeURIComponent(track?.getAttribute('src') ?? '')).toContain('Add your first space');
    Object.defineProperty(video, 'currentTime', { value: 2, configurable: true });
    fireEvent.timeUpdate(video);
    expect(screen.getByTestId('caption-preview-line')).toHaveTextContent('Add your first space');
    Object.defineProperty(video, 'currentTime', { value: 9, configurable: true });
    fireEvent.timeUpdate(video);
    expect(screen.queryByTestId('caption-preview-line')).toBeNull();
  });

  it('makes both languages again from the video after a yes, and says when that fails', async () => {
    answerVideos();
    answerQuery(VIDEO_CAPTIONS, { data: { videoCaptions: [makeCaptionTrack()] } });
    mount();
    const regenerate = () => fireEvent.click(screen.getByRole('button', { name: en('websiteApp.apps.captions.regenerate') }));
    const dialog = () => screen.findByRole('dialog', { name: en('websiteApp.apps.captions.regenerateTitle') });
    regenerate();
    fireEvent.click(within(await dialog()).getByRole('button', { name: en('shell.common.cancel') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mutationOf(REGENERATE_VIDEO_CAPTIONS)).not.toHaveBeenCalled();
    regenerate();
    fireEvent.click(within(await dialog()).getByRole('button', { name: en('websiteApp.apps.captions.regenerate') }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('websiteApp.apps.captions.regenerated')));
    expect(mutationOf(REGENERATE_VIDEO_CAPTIONS)).toHaveBeenCalledWith({ variables: { owner_kind: 'APP_PROMO', owner_id: 'venue' } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    mutationOf(REGENERATE_VIDEO_CAPTIONS).mockRejectedValueOnce(new Error('nope'));
    regenerate();
    fireEvent.click(within(await dialog()).getByRole('button', { name: en('websiteApp.apps.captions.regenerate') }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('nope'));
  });
});
