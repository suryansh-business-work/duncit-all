import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { ConfirmProvider } from '@duncit/dialogs';
import TutorialsPage from '../../src/pages/tutorials/TutorialsPage';
import { CREATE_TUTORIAL, DELETE_TUTORIAL, SET_TUTORIAL_STATUS, TUTORIAL_STATS, TUTORIAL_TOPICS, UPDATE_TUTORIAL } from '../../src/pages/tutorials/queries';
import { renderWithProviders } from '../testkit';
import { makeLearning, settingsMock, statsMock, studioAppsMock, tableMock, topicsMock } from '../mocks/learnings.mock';

const h = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), picker: vi.fn() }));
vi.mock('@duncit/dialogs', async (original) => ({
  ...(await original<object>()),
  notifySuccess: h.success,
  notifyError: h.error,
}));
// The upload dialog is the package's own, tested there; here it answers with the file it was given.
vi.mock('@duncit/media-picker', async (original) => ({
  ...(await original<object>()),
  MediaPickerDialog: (props: { open: boolean; accept: string; onPicked: (url: string) => void; onClose: () => void }) => {
    h.picker(props);
    if (!props.open) return null;
    const video = props.accept.startsWith('video');
    return (
      <div data-testid="media-picker">
        <button type="button" onClick={() => props.onPicked(video ? 'https://ik.imagekit.io/duncit/new.mp4' : 'https://ik.imagekit.io/duncit/new.jpg')}>
          pick file
        </button>
        <button type="button" onClick={props.onClose}>close picker</button>
      </div>
    );
  },
}));

const renderPage = (mocks: MockedResponse[], rows = [makeLearning()]) =>
  renderWithProviders(
    <ConfirmProvider>
      <TutorialsPage />
    </ConfirmProvider>,
    { mocks: [settingsMock(), statsMock(), topicsMock(), studioAppsMock(), tableMock(rows), ...mocks] },
  );

type Variables = { tutorial_id?: string; input: Record<string, unknown> };
const writes = (query: MockedResponse['request']['query'], field: string, sent: Variables[]): MockedResponse => ({
  request: {
    query,
    variables: (variables) => {
      sent.push(variables as Variables);
      return true;
    },
  },
  result: { data: { [field]: { __typename: 'Tutorial', id: 't1' } } },
});
const refuses = (query: MockedResponse['request']['query'], code: string, message: string): MockedResponse => ({
  request: { query, variables: () => true },
  result: { errors: [{ message, extensions: { code, errors: 'not a list' } }] as never },
});

const openNew = async () => {
  fireEvent.click(await screen.findByTestId('tutorial-new'));
  return screen.findByTestId('tutorial-form');
};
const pickFile = async (button: string) => {
  fireEvent.click(screen.getByRole('button', { name: button }));
  fireEvent.click(await screen.findByText('pick file'));
};
const video = () => screen.getByTestId('tutorial-form').querySelector('video') as HTMLVideoElement;
const readLength = (seconds: number) => {
  Object.defineProperty(video(), 'duration', { value: seconds, configurable: true });
  fireEvent.loadedMetadata(video());
};

beforeEach(() => {
  h.success.mockClear();
  h.error.mockClear();
  h.picker.mockClear();
});

describe('a new learning', () => {
  it('is saved with its video, its length, its words and its topic', async () => {
    const sent: Variables[] = [];
    renderPage([writes(CREATE_TUTORIAL, 'createTutorial', sent)]);
    await openNew();
    await pickFile('Choose video');
    readLength(64.6);
    expect(await screen.findByText('Length: 1:05')).toBeInTheDocument();
    await pickFile('Choose thumbnail');
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: ' Join a pod ' } });
    fireEvent.click(screen.getByTestId('tutorial-form-save'));
    await waitFor(() => expect(h.success).toHaveBeenCalledWith('Learning created'));
    expect(sent[0].input).toEqual({
      title: 'Join a pod',
      description: '',
      topic: 'joining',
      language: 'en',
      video_url: 'https://ik.imagekit.io/duncit/new.mp4',
      // A new Learning has no recording in the other language yet.
      audio_versions: [],
      thumbnail_url: 'https://ik.imagekit.io/duncit/new.jpg',
      duration_sec: 65,
      status: 'DRAFT',
      sort_order: 0,
      apps: [],
      audio_versions: [],
    });
    await waitFor(() => expect(screen.queryByTestId('tutorial-form')).toBeNull());
  });

  it('is listed on the app pages picked by name', async () => {
    const sent: Variables[] = [];
    renderPage([writes(CREATE_TUTORIAL, 'createTutorial', sent)]);
    await openNew();
    await pickFile('Choose video');
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Join' } });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Show on app pages' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Duncit Venue' }));
    fireEvent.click(screen.getByRole('option', { name: 'Duncit' }));
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    fireEvent.click(screen.getByTestId('tutorial-form-save'));
    await waitFor(() => expect(h.success).toHaveBeenCalledWith('Learning created'));
    expect(sent[0].input.apps).toEqual(['venue', 'duncit']);
  });

  it('hands the upload dialog the Learnings limits and the device only', async () => {
    renderPage([]);
    await openNew();
    const props = h.picker.mock.calls.map(([call]) => call).find((call) => call.accept === 'video/*');
    expect(props).toMatchObject({
      deviceOnly: true,
      folder: '/support/tutorials',
      videoRules: { maxMb: 100, formats: ['mp4', 'webm'], minSeconds: 10, maxSeconds: 180, vertical: false },
    });
  });

  it('keeps the length it had when the browser cannot read the new one', async () => {
    renderPage([]);
    await openNew();
    await pickFile('Choose video');
    readLength(Number.NaN);
    expect(screen.queryByText(/^Length:/)).toBeNull();
  });

  it('asks for what is missing and sends nothing', async () => {
    const sent: Variables[] = [];
    renderPage([writes(CREATE_TUTORIAL, 'createTutorial', sent)]);
    await openNew();
    fireEvent.click(screen.getByTestId('tutorial-form-save'));
    expect(await screen.findByText('Give the learning a title.')).toBeInTheDocument();
    expect(screen.getByText('Upload the video first.')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('shows why the server refused it, and stays open', async () => {
    renderPage([refuses(CREATE_TUTORIAL, 'BAD_USER_INPUT', 'The video is too large (max 10 MB)')]);
    await openNew();
    await pickFile('Choose video');
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Join' } });
    fireEvent.click(screen.getByTestId('tutorial-form-save'));
    expect(await screen.findByText('The video is too large (max 10 MB)')).toBeInTheDocument();
    expect(screen.getByTestId('tutorial-form')).toBeInTheDocument();
  });

  it('keeps a transport failure to the console\'s own words, and closes on Cancel', async () => {
    renderPage([refuses(CREATE_TUTORIAL, 'INTERNAL_SERVER_ERROR', 'E11000 stack trace')]);
    await openNew();
    await pickFile('Choose video');
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Join' } });
    fireEvent.click(screen.getByTestId('tutorial-form-save'));
    expect(await screen.findByText("Couldn't save the learning.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('tutorial-form')).toBeNull());
  });

  it('closes the upload dialogs without changing anything', async () => {
    renderPage([]);
    await openNew();
    fireEvent.click(screen.getByRole('button', { name: 'Choose video' }));
    fireEvent.click(await screen.findByText('close picker'));
    fireEvent.click(screen.getByRole('button', { name: 'Choose thumbnail' }));
    fireEvent.click(await screen.findByText('close picker'));
    await waitFor(() => expect(screen.queryByTestId('media-picker')).toBeNull());
    expect(video()).toBeNull();
  });
});

describe('an existing learning', () => {
  it('opens with what it holds, and saves the change', async () => {
    const sent: Variables[] = [];
    renderPage([writes(UPDATE_TUTORIAL, 'updateTutorial', sent)], [makeLearning({ thumbnail_url: 'https://ik.imagekit.io/duncit/old.jpg', language: 'hi', apps: ['host'] })]);
    fireEvent.click(await screen.findByTestId('row-action-edit'));
    await screen.findByTestId('tutorial-form');
    expect(screen.getByLabelText(/^Title/)).toHaveValue('Join a pod');
    expect(screen.getByRole('button', { name: 'Replace video' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove thumbnail' }));
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Join any pod' } });
    fireEvent.click(screen.getByTestId('tutorial-form-save'));
    await waitFor(() => expect(h.success).toHaveBeenCalledWith('Learning updated'));
    expect(sent[0]).toMatchObject({
      tutorial_id: 't1',
      input: { title: 'Join any pod', thumbnail_url: '', language: 'hi', duration_sec: 60, status: 'PUBLISHED', apps: ['host'] },
    });
  });

  it('is deleted only after a yes', async () => {
    const asked: unknown[] = [];
    renderPage([
      { request: { query: DELETE_TUTORIAL, variables: (variables) => { asked.push(variables); return true; } }, result: { data: { deleteTutorial: true } } },
    ]);
    fireEvent.click(await screen.findByTestId('row-action-delete'));
    fireEvent.click(await screen.findByTestId('confirm-dialog-cancel'));
    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).toBeNull());
    expect(asked).toEqual([]);
    fireEvent.click(screen.getByTestId('row-action-delete'));
    fireEvent.click(await screen.findByTestId('confirm-dialog-confirm'));
    await waitFor(() => expect(h.success).toHaveBeenCalledWith('Learning deleted'));
    expect(asked).toEqual([{ tutorial_id: 't1' }]);
  });

  it('says so when it cannot be deleted', async () => {
    renderPage([{ request: { query: DELETE_TUTORIAL, variables: () => true }, error: new Error('down') }]);
    fireEvent.click(await screen.findByTestId('row-action-delete'));
    fireEvent.click(await screen.findByTestId('confirm-dialog-confirm'));
    await waitFor(() => expect(h.error).toHaveBeenCalledWith("Couldn't delete the learning."));
  });

  it('is published from its row', async () => {
    renderPage(
      [{ request: { query: SET_TUTORIAL_STATUS, variables: { tutorial_id: 't1', status: 'PUBLISHED' } }, result: { data: { setTutorialStatus: { __typename: 'Tutorial', id: 't1', status: 'PUBLISHED' } } } }],
      [makeLearning({ status: 'DRAFT' })],
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Actions: Join a pod' }));
    fireEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Publish' }));
    await waitFor(() => expect(h.success).toHaveBeenCalledWith('Published. Members can watch it now.'));
  });
});

describe('what the page reads', () => {
  it('names a topic it does not know by its key', async () => {
    renderPage([], [makeLearning({ topic: 'retired-topic', language: 'hi' })]);
    expect(await screen.findByText('retired-topic')).toBeInTheDocument();
    expect(screen.getByText('Hindi')).toBeInTheDocument();
  });

  it('says when the topics or the figures cannot be read', async () => {
    renderWithProviders(
      <ConfirmProvider>
        <TutorialsPage />
      </ConfirmProvider>,
      {
        mocks: [
          settingsMock(),
          tableMock([]),
          { request: { query: TUTORIAL_TOPICS }, error: new Error('down'), maxUsageCount: 5 },
          { request: { query: TUTORIAL_STATS }, error: new Error('down'), maxUsageCount: 5 },
        ],
      },
    );
    expect(await screen.findByText("Couldn't load the topic list.")).toBeInTheDocument();
    expect(await screen.findByText("Couldn't load learning stats.")).toBeInTheDocument();
  });

  it('lists the most watched', async () => {
    renderWithProviders(
      <ConfirmProvider>
        <TutorialsPage />
      </ConfirmProvider>,
      {
        mocks: [
          settingsMock(),
          topicsMock(),
          tableMock([]),
          {
            request: { query: TUTORIAL_STATS },
            result: {
              data: {
                tutorialStats: {
                  __typename: 'TutorialStats',
                  total_views: 12,
                  unique_viewers: 9,
                  published_tutorials: 1,
                  total_likes: 4,
                  total_comments: 3,
                  top_tutorials: [{ __typename: 'TutorialViewStat', tutorial_id: 't1', title: 'Host a pod', view_count: 12, like_count: 4, comment_count: 3 }],
                },
              },
            },
            maxUsageCount: 5,
          },
        ],
      },
    );
    expect(await screen.findByText('Host a pod')).toBeInTheDocument();
    expect(screen.getByText('Views: 12 · Likes: 4 · Comments: 3')).toBeInTheDocument();
  });
});
