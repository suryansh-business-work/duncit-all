import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, useLocation } from 'react-router';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifySuccess } from '@duncit/dialogs';
import AppDetailsTab from '../../src/pages/website/apps/details/AppDetailsTab';
import { APP_PAGES, SAVE_APP_PAGE, VIDEO_CAPTIONS } from '../../src/pages/website/apps/queries';
import { renderWithProviders } from '../testkit';
import { en } from '../en';
import { answerQuery, mutationOf, queryOptions, resetApollo, setMutationBusy } from '../hooks-mock';
import { answerStudioApps, makeAppPage, makeCaptionTrack } from '../mocks/apps.mock';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../hooks-mock')).hooks,
}));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), notifySuccess: vi.fn() }));
const h = vi.hoisted(() => ({ picker: vi.fn(), next: '' }));
// The upload dialog is @duncit/media-picker's own; here it hands back `h.next` (or a file of the kind asked for).
vi.mock('@duncit/media-picker', () => ({
  MediaPickerDialog: (props: { open: boolean; accept: string; folder: string; onPicked: (url: string) => void; onClose: () => void }) => {
    h.picker(props);
    if (!props.open) return null;
    const url = h.next || (props.accept.startsWith('video') ? 'https://ik.imagekit.io/duncit/promo.mp4' : 'https://ik.imagekit.io/duncit/shot.jpg');
    return (
      <div data-testid="media-picker">
        <button type="button" onClick={() => props.onPicked(url)}>
          pick file
        </button>
        <button type="button" onClick={props.onClose}>
          close picker
        </button>
      </div>
    );
  },
}));

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.search}</p>;
}

const mount = (page = makeAppPage(), appId = 'venue') => {
  answerQuery(APP_PAGES, { data: { appPages: [page] } });
  return renderWithProviders(<></>, {
    initialEntries: ['/apps/venue'],
    routes: <Route path="/apps/venue" element={<><AppDetailsTab appId={appId} /><Where /></>} />,
  });
};

const save = () => fireEvent.click(screen.getByTestId('app-page-save'));
const pick = async (button: string) => {
  fireEvent.click(screen.getByRole('button', { name: en(button) }));
  fireEvent.click(await screen.findByText('pick file'));
};
const sent = () => mutationOf(SAVE_APP_PAGE).mock.calls[0][0];

beforeEach(() => {
  resetApollo();
  answerStudioApps();
  h.next = '';
  h.picker.mockClear();
  vi.mocked(notifySuccess).mockClear();
});

describe('AppDetailsTab', () => {
  it('saves the whole page as edited, then says so', async () => {
    mount();
    fireEvent.change(screen.getByLabelText(new RegExp(`^${en('websiteApp.apps.page.tagline')}`)), { target: { value: 'Bookings made easy' } });
    fireEvent.change(screen.getByLabelText(en('websiteApp.apps.page.highlight', { n: 1 })), { target: { value: 'Payouts weekly' } });
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.apps.page.addHighlight') }));
    fireEvent.change(screen.getByLabelText(en('websiteApp.apps.page.highlight', { n: 2 })), { target: { value: 'Guests list' } });
    fireEvent.click(screen.getByLabelText(new RegExp(en('websiteApp.apps.page.isPublished'))));
    save();
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('websiteApp.apps.page.saved')));
    expect(sent()).toEqual({
      variables: {
        app_id: 'venue',
        input: {
          tagline: 'Bookings made easy',
          about: 'Bookings, payouts and guests in one place.',
          highlights: ['Payouts weekly', 'Guests list'],
          screenshots: [],
          promo_video_url: '',
          promo_thumbnail_url: '',
          promo_duration_sec: 0,
          promo_language: 'en',
          is_published: true,
        },
      },
    });
  });

  it('adds screenshots once each from the picture folder, and removes them in place', async () => {
    mount(makeAppPage({ screenshots: ['https://ik.imagekit.io/a.jpg'] }));
    await pick('websiteApp.apps.page.addScreenshot');
    expect(h.picker).toHaveBeenCalledWith(expect.objectContaining({ open: true, folder: '/website/apps/screenshots', accept: 'image/*' }));
    expect(screen.getByRole('img', { name: en('websiteApp.apps.page.screenshot', { n: 2 }) })).toHaveAttribute('src', 'https://ik.imagekit.io/duncit/shot.jpg');
    h.next = 'https://ik.imagekit.io/a.jpg';
    await pick('websiteApp.apps.page.addScreenshot');
    expect(screen.getAllByRole('img')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.apps.page.removeScreenshot', { n: 1 }) }));
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.apps.page.removeHighlight', { n: 1 }) }));
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.apps.page.addScreenshot') }));
    fireEvent.click(await screen.findByText('close picker'));
    await waitFor(() => expect(screen.queryByTestId('media-picker')).toBeNull());
    save();
    await waitFor(() => expect(sent().variables.input).toMatchObject({ highlights: [], screenshots: ['https://ik.imagekit.io/duncit/shot.jpg'] }));
  });

  it('uploads the promo video from the device, reads its length and takes a cover and a language', async () => {
    mount();
    expect(screen.getByText(en('websiteApp.apps.page.promoHint'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.apps.page.choosePromo') }));
    fireEvent.click(await screen.findByText('close picker'));
    await waitFor(() => expect(screen.queryByTestId('media-picker')).toBeNull());
    await pick('websiteApp.apps.page.choosePromo');
    expect(h.picker).toHaveBeenCalledWith(expect.objectContaining({ open: true, folder: '/website/apps', accept: 'video/*', deviceOnly: true }));
    const video = screen.getByLabelText(en('websiteApp.apps.page.promo')) as HTMLVideoElement;
    Object.defineProperty(video, 'duration', { value: 0, configurable: true });
    fireEvent.loadedMetadata(video);
    expect(screen.getByText(en('websiteApp.apps.page.promoHint'))).toBeInTheDocument();
    Object.defineProperty(video, 'duration', { value: 64.6, configurable: true });
    fireEvent.loadedMetadata(video);
    expect(await screen.findByText(en('websiteApp.apps.page.promoLength', { duration: '1:05' }))).toBeInTheDocument();
    await pick('websiteApp.apps.page.chooseThumbnail');
    expect(screen.getByRole('img', { name: en('websiteApp.apps.page.promoThumbnail') })).toHaveAttribute('src', 'https://ik.imagekit.io/duncit/shot.jpg');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: en('websiteApp.apps.page.promoLanguageLabel') }));
    fireEvent.click(await screen.findByRole('option', { name: 'Hindi' }));
    save();
    await waitFor(() =>
      expect(sent().variables.input).toMatchObject({
        promo_video_url: 'https://ik.imagekit.io/duncit/promo.mp4',
        promo_duration_sec: 65,
        promo_thumbnail_url: 'https://ik.imagekit.io/duncit/shot.jpg',
        promo_language: 'hi',
      }),
    );
  });

  it('removes the promo and its cover, which clears the length', async () => {
    mount(makeAppPage({ promo_video_url: 'https://ik.imagekit.io/p.mp4', promo_duration_sec: 30, promo_thumbnail_url: 'https://ik.imagekit.io/c.jpg' }));
    expect(screen.getByRole('button', { name: en('websiteApp.apps.page.replacePromo') })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.apps.page.removePromo') }));
    fireEvent.click(screen.getByRole('button', { name: en('websiteApp.apps.page.removeThumbnail') }));
    expect(screen.getByRole('button', { name: en('websiteApp.apps.page.chooseThumbnail') })).toBeInTheDocument();
    save();
    await waitFor(() => expect(sent().variables.input).toMatchObject({ promo_video_url: '', promo_duration_sec: 0, promo_thumbnail_url: '' }));
  });

  it('shows what is wrong with each field and sends nothing', async () => {
    mount(
      makeAppPage({
        highlights: Array.from({ length: 7 }, (_, i) => `Point ${i}`),
        screenshots: Array.from({ length: 9 }, (_, i) => `https://ik.imagekit.io/${i}.jpg`),
        promo_video_url: 'https://ik.imagekit.io/p.mp4',
        promo_duration_sec: 901,
        promo_thumbnail_url: 'ftp://cover.jpg',
      }),
    );
    expect(screen.getByRole('button', { name: en('websiteApp.apps.page.addHighlight') })).toBeDisabled();
    expect(screen.getByRole('button', { name: en('websiteApp.apps.page.addScreenshot') })).toBeDisabled();
    save();
    expect(await screen.findByText(en('websiteApp.apps.page.highlightsTooMany', { max: 6 }))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.apps.page.screenshotsTooMany', { max: 8 }))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.apps.page.promoDuration', { max: 900 }))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.apps.page.promoThumbnailHttps'))).toBeInTheDocument();
    expect(mutationOf(SAVE_APP_PAGE)).not.toHaveBeenCalled();
  });

  it('names an empty highlight, the first wrong screenshot and a wrong promo address', async () => {
    mount(makeAppPage({ highlights: [' '], screenshots: ['http://ik.imagekit.io/a.jpg'], promo_video_url: 'ftp://promo.mp4' }));
    save();
    expect(await screen.findByText(en('websiteApp.apps.page.highlightRequired'))).toBeInTheDocument();
    expect(await screen.findByText(en('websiteApp.apps.page.screenshotHttps'))).toBeInTheDocument();
    expect(screen.getByText(en('websiteApp.apps.page.promoVideoHttps'))).toBeInTheDocument();
  });

  it('keeps the form and shows the server refusal', async () => {
    mutationOf(SAVE_APP_PAGE).mockRejectedValueOnce(new Error('Network down'));
    mount();
    save();
    expect(await screen.findByText('Network down')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('shows the save under way', () => {
    setMutationBusy(SAVE_APP_PAGE, true);
    mount();
    expect(screen.getByTestId('app-page-save')).toBeDisabled();
  });

  it('shows the loading, the failure and an app the server does not know', () => {
    answerQuery(APP_PAGES, { loading: true });
    const first = renderWithProviders(<AppDetailsTab appId="venue" />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    first.unmount();
    answerQuery(APP_PAGES, { error: new Error('down') });
    const second = renderWithProviders(<AppDetailsTab appId="venue" />);
    expect(screen.getByText(en('websiteApp.apps.loadFailed'))).toBeInTheDocument();
    second.unmount();
    mount(makeAppPage(), 'pets');
    expect(screen.getByText(en('websiteApp.apps.unknownApp', { app: 'pets' }))).toBeInTheDocument();
  });
});

describe('PromoCaptionsStatus', () => {
  it('says subtitles come with a promo video, and reads none until there is one', () => {
    mount();
    expect(screen.getByText(en('websiteApp.apps.page.captionsNone'))).toBeInTheDocument();
    expect(queryOptions.get(VIDEO_CAPTIONS)?.skip).toBe(true);
  });

  it('shows each language of the promo subtitles and links to the editor', async () => {
    answerQuery(VIDEO_CAPTIONS, { data: { videoCaptions: [makeCaptionTrack({ language: 'hi', status: 'PENDING' })] } });
    mount(makeAppPage({ promo_video_url: 'https://ik.imagekit.io/p.mp4', promo_duration_sec: 30 }));
    expect(queryOptions.get(VIDEO_CAPTIONS)?.variables).toEqual({ owner_kind: 'APP_PROMO', owner_id: 'venue' });
    const block = screen.getByText(en('websiteApp.apps.page.captions')).parentElement as HTMLElement;
    expect(within(block).getByText(`English: ${en('websiteApp.apps.captions.statusNONE')}`)).toBeInTheDocument();
    expect(within(block).getByText(`Hindi: ${en('websiteApp.apps.captions.statusPENDING')}`)).toBeInTheDocument();
    fireEvent.click(within(block).getByRole('link', { name: en('websiteApp.apps.page.editCaptions') }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('?selectedtab=captions&video=promo'));
  });

  it('says so when the promo subtitles cannot be read', () => {
    answerQuery(VIDEO_CAPTIONS, { error: new Error('down') });
    mount(makeAppPage({ promo_video_url: 'https://ik.imagekit.io/p.mp4', promo_duration_sec: 30 }));
    expect(screen.getByText(en('websiteApp.apps.captions.loadFailed'))).toBeInTheDocument();
  });
});
