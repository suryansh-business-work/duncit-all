import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { TutorialSettings } from '@duncit/gql-types';
import TutorialForm, { type TutorialFormProps } from '../src/tutorial-form/tutorial.form';
import TutorialAppsField from '../src/tutorial-form/TutorialAppsField';
import VideoRulesLine from '../src/tutorial-form/VideoRulesLine';
import { blankTutorialValues } from '../src/tutorial-form/tutorial.types';
import { renderWithProviders } from './testkit';

const h = vi.hoisted(() => ({ picker: vi.fn() }));
// The upload dialog is @duncit/media-picker's own, tested there; here it answers with a file of the kind asked for.
vi.mock('@duncit/media-picker', () => ({
  MediaPickerDialog: (props: { open: boolean; accept: string; onPicked: (url: string) => void; onClose: () => void }) => {
    h.picker(props);
    if (!props.open) return null;
    const url = props.accept.startsWith('video') ? 'https://ik.imagekit.io/duncit/new.mp4' : 'https://ik.imagekit.io/duncit/new.jpg';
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

const settings = (over: Partial<TutorialSettings> = {}): TutorialSettings => ({
  video_storage: 'AUTO',
  max_video_mb: 100,
  effective_max_video_mb: 100,
  allowed_video_formats: ['mp4', 'webm'],
  min_duration_sec: 10,
  max_duration_sec: 180,
  require_vertical: false,
  require_thumbnail: false,
  require_description: false,
  allow_comments: true,
  allow_share: true,
  allow_download: false,
  allow_save: true,
  allow_rating: true,
  allow_report: true,
  show_insights: true,
  updated_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

const onSubmit = vi.fn();
const onCancel = vi.fn();
const renderForm = (over: Partial<TutorialFormProps> = {}) =>
  renderWithProviders(
    <TutorialForm
      initialValues={blankTutorialValues('joining', ['venue'])}
      topicOptions={[{ value: 'joining', label: 'Joining pods' }]}
      appOptions={[
        { value: 'duncit', label: 'Duncit' },
        { value: 'venue', label: 'Duncit Venue' },
      ]}
      settings={null}
      submitting={false}
      errorMessage={null}
      onSubmit={onSubmit}
      onCancel={onCancel}
      {...over}
    />,
  );

const pickFile = async (button: string) => {
  fireEvent.click(screen.getByRole('button', { name: button }));
  fireEvent.click(await screen.findByText('pick file'));
};
const readLength = (seconds: number, name = 'Video') => {
  const video = screen.getByLabelText(name, { selector: 'video' });
  Object.defineProperty(video, 'duration', { value: seconds, configurable: true });
  fireEvent.loadedMetadata(video);
};

beforeEach(() => {
  onSubmit.mockClear();
  onCancel.mockClear();
  h.picker.mockClear();
});

describe('TutorialForm', () => {
  it('sends the video, its length, the cover, the words and the app pages', async () => {
    renderForm();
    await pickFile('Choose video');
    readLength(64.6);
    expect(await screen.findByText('Length: 1:05')).toBeInTheDocument();
    await pickFile('Choose thumbnail');
    expect(screen.getByRole('img', { name: 'Thumbnail (optional)' })).toHaveAttribute('src', 'https://ik.imagekit.io/duncit/new.jpg');
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: ' Join a pod ' } });
    expect(screen.getByRole('combobox', { name: 'Show on app pages' })).toHaveTextContent('Duncit Venue');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Show on app pages' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Duncit' }));
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    fireEvent.click(screen.getByTestId('tutorial-form-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      title: 'Join a pod',
      topic: 'joining',
      video_url: 'https://ik.imagekit.io/duncit/new.mp4',
      thumbnail_url: 'https://ik.imagekit.io/duncit/new.jpg',
      duration_sec: 65,
      apps: ['venue', 'duncit'],
    });
  });

  it('keeps the length when the browser cannot read it, and removes a cover', async () => {
    renderForm({ initialValues: { ...blankTutorialValues('joining'), thumbnail_url: 'https://ik.imagekit.io/old.jpg' } });
    await pickFile('Choose video');
    readLength(Number.NaN);
    expect(screen.queryByText(/^Length:/)).toBeNull();
    expect(screen.getByText('A vertical video of about 2–3 minutes works best.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove thumbnail' }));
    expect(screen.getByRole('button', { name: 'Choose thumbnail' })).toBeInTheDocument();
  });

  it('adds the same video in the other language, holds it to the same length, and removes it', async () => {
    renderForm({ initialValues: { ...blankTutorialValues('joining'), title: 'Join', video_url: 'https://ik.imagekit.io/en.mp4', duration_sec: 60 } });
    const hindi = 'The same video in Hindi (optional)';
    expect(screen.getByText(/^Viewers can switch to Hindi/)).toBeInTheDocument();
    await pickFile('Choose Hindi video');
    readLength(90, hindi);
    fireEvent.click(screen.getByTestId('tutorial-form-save'));
    expect(await screen.findByText('The Hindi video must be as long as the main video, within 2 seconds.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    readLength(61, hindi);
    fireEvent.click(screen.getByTestId('tutorial-form-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].audio_versions).toEqual([{ language: 'hi', video_url: 'https://ik.imagekit.io/duncit/new.mp4', duration_sec: 61 }]);
    expect(screen.getByRole('button', { name: 'Replace Hindi video' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Hindi video' }));
    expect(screen.getByRole('button', { name: 'Choose Hindi video' })).toBeInTheDocument();
    expect(screen.queryByLabelText(hindi, { selector: 'video' })).toBeNull();
  });

  it('asks for English beside a Hindi video', () => {
    renderForm({ initialValues: { ...blankTutorialValues('joining'), language: 'hi' } });
    expect(screen.getByRole('button', { name: 'Choose English video' })).toBeInTheDocument();
  });

  it('drops the other language when the main video is replaced', async () => {
    const hindi = { language: 'hi' as const, video_url: 'https://ik.imagekit.io/hi.mp4', duration_sec: 60 };
    renderForm({ initialValues: { ...blankTutorialValues('joining'), title: 'Join', video_url: 'https://ik.imagekit.io/en.mp4', duration_sec: 60, audio_versions: [hindi] } });
    expect(screen.getByRole('button', { name: 'Replace Hindi video' })).toBeInTheDocument();
    await pickFile('Replace video');
    expect(await screen.findByRole('button', { name: 'Choose Hindi video' })).toBeInTheDocument();
  });

  it('closes the upload dialogs without changing anything', async () => {
    renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Choose video' }));
    fireEvent.click(await screen.findByText('close picker'));
    fireEvent.click(screen.getByRole('button', { name: 'Choose thumbnail' }));
    fireEvent.click(await screen.findByText('close picker'));
    await waitFor(() => expect(screen.queryByTestId('media-picker')).toBeNull());
    expect(screen.getByTestId('tutorial-form').querySelector('video')).toBeNull();
  });

  it('asks for what is missing and sends nothing, then Cancel leaves', async () => {
    renderForm({ errorMessage: 'The server said no.' });
    expect(screen.getByText('The server said no.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('tutorial-form-save'));
    expect(await screen.findByText('Give the learning a title.')).toBeInTheDocument();
    expect(screen.getByText('Upload the video first.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('applies the Learnings settings: a required cover and description, the limits, and the link to change them', async () => {
    renderForm({ settings: settings({ require_thumbnail: true, require_description: true }), settingsHref: '/learnings/settings' });
    expect(screen.getByText('Thumbnail')).toBeInTheDocument();
    expect(screen.getByTestId('tutorial-video-rules')).toHaveTextContent('Up to 100 MB');
    fireEvent.click(screen.getByTestId('tutorial-form-save'));
    expect(await screen.findByText('Add a thumbnail.')).toBeInTheDocument();
    expect(screen.getByText('Add a description.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Change in Settings' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/learnings/settings');
  });

  it('warns when there is no topic, with the way to add one only where the console has it', () => {
    const blank = blankTutorialValues();
    const { unmount } = renderForm({ initialValues: blank, topicOptions: [], topicsHref: '/learnings/topics' });
    expect(screen.getByText('Add a topic first under Learnings → Topics.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Add a topic' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/learnings/topics');
    unmount();
    renderForm({ initialValues: blank, topicOptions: [] });
    expect(screen.getByText('Add a topic first under Learnings → Topics.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Add a topic' })).toBeNull();
  });

  it('spins the save while it is in flight', () => {
    renderForm({ submitting: true });
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });
});

describe('VideoRulesLine', () => {
  it('states no limits before the settings are known', () => {
    const { container } = renderWithProviders(<VideoRulesLine settings={null} />);
    expect(container.querySelector('[data-testid="tutorial-video-rules"]')).toBeNull();
  });

  it('names the store, the vertical rule, and links to Settings only when given where', () => {
    const { unmount } = renderWithProviders(<VideoRulesLine settings={settings({ video_storage: 'VPS', require_vertical: true })} />);
    const rules = screen.getByTestId('tutorial-video-rules');
    expect(within(rules).getByText('Kept on the VPS')).toBeInTheDocument();
    expect(within(rules).getByText('Vertical only')).toBeInTheDocument();
    expect(within(rules).getByText('MP4, WEBM')).toBeInTheDocument();
    expect(within(rules).getByText('0:10 to 3:00')).toBeInTheDocument();
    expect(within(rules).queryByRole('link')).toBeNull();
    unmount();
    renderWithProviders(<VideoRulesLine settings={settings({ video_storage: 'IMAGEKIT' })} />);
    expect(screen.getByText('Kept on ImageKit')).toBeInTheDocument();
    expect(screen.queryByText('Vertical only')).toBeNull();
  });

  it('reads AUTO storage as ImageKit or the VPS', () => {
    renderWithProviders(<VideoRulesLine settings={settings()} />);
    expect(screen.getByText('ImageKit, or the VPS for large files')).toBeInTheDocument();
  });
});

describe('TutorialAppsField', () => {
  it('reads an app it no longer offers by its id, so the tag is not lost', () => {
    renderWithProviders(<TutorialAppsField value={['venue', 'retired']} options={[{ value: 'venue', label: 'Duncit Venue' }]} onChange={vi.fn()} />);
    expect(screen.getByRole('combobox', { name: 'Show on app pages' })).toHaveTextContent('Duncit Venue, retired');
  });
});
