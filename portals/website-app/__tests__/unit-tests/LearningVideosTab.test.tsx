import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, useLocation } from 'react-router';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import LearningVideosTab from '../../src/pages/website/apps/videos/LearningVideosTab';
import {
  APP_TUTORIAL_TOPICS,
  APP_TUTORIALS_TABLE,
  CREATE_APP_TUTORIAL,
  DELETE_APP_TUTORIAL,
  SET_APP_TUTORIAL_STATUS,
  UPDATE_APP_TUTORIAL,
} from '../../src/pages/website/apps/queries';
import { renderWithProviders } from '../testkit';
import { en } from '../en';
import { answerQuery, mutationOf, queryOptions, resetApollo, setMutationBusy } from '../hooks-mock';
import { answerStudioApps, makeAppTutorial } from '../mocks/apps.mock';
import { tablePageMock } from '../mocks/table';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('../hooks-mock')).hooks,
}));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
}));
// The upload dialog is @duncit/media-picker's own; here it hands back a video.
vi.mock('@duncit/media-picker', () => ({
  MediaPickerDialog: (props: { open: boolean; onPicked: (url: string) => void }) =>
    props.open ? (
      <button type="button" onClick={() => props.onPicked('https://ik.imagekit.io/duncit/new.mp4')}>
        pick file
      </button>
    ) : null,
}));

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.search}</p>;
}

const draft = makeAppTutorial();
const live = makeAppTutorial({ id: 't2', title: 'Get paid', status: 'PUBLISHED', language: 'hi', thumbnail_url: 'https://ik.imagekit.io/cover.jpg', sort_order: 2 });
const topics = { tutorialTopics: [{ __typename: 'TutorialTopic', id: 'k1', key: 'joining', label: 'Joining pods' }] };

const mount = () =>
  renderWithProviders(<></>, {
    mocks: [tablePageMock(APP_TUTORIALS_TABLE, 'tutorialsTable', 'TutorialPage', [draft, live])],
    initialEntries: ['/apps/venue'],
    routes: <Route path="/apps/venue" element={<><LearningVideosTab appId="venue" /><Where /></>} />,
  });

const rowOf = async (title: string) => (await screen.findByText(title)).closest('[role="row"]') as HTMLElement;
const confirmDialog = () => screen.findByRole('dialog', { name: en('support.tutorials.deleteTitle') });

beforeEach(() => {
  resetApollo();
  answerStudioApps();
  answerQuery(APP_TUTORIAL_TOPICS, { data: topics });
  vi.mocked(notifySuccess).mockClear();
  vi.mocked(notifyError).mockClear();
});

describe('LearningVideosTab', () => {
  it("lists this app's videos with their state, language and reach", async () => {
    mount();
    const row = await rowOf('Add your first space');
    expect(within(row).getByText('Rooms, tables and slots')).toBeInTheDocument();
    expect(within(row).getByText(en('support.tutorials.statusDraft'))).toBeInTheDocument();
    expect(within(row).getByText('English')).toBeInTheDocument();
    expect(within(row).getByText('1:35')).toBeInTheDocument();
    const other = await rowOf('Get paid');
    expect(within(other).getByText(en('support.tutorials.statusPublished'))).toBeInTheDocument();
    expect(within(other).getByText('Hindi')).toBeInTheDocument();
    expect(queryOptions.get(APP_TUTORIAL_TOPICS)?.skip).toBe(true);
  });

  it('writes a new video listed under this app', async () => {
    mount();
    fireEvent.click(screen.getByTestId('app-video-new'));
    const dialog = await screen.findByRole('dialog', { name: en('support.tutorials.newTitle') });
    expect(within(dialog).getByRole('combobox', { name: en('support.tutorials.fieldApps') })).toHaveTextContent('Duncit Venue');
    fireEvent.change(within(dialog).getByLabelText(/^Title/), { target: { value: 'Open the doors' } });
    fireEvent.click(within(dialog).getByRole('button', { name: en('support.tutorials.chooseVideo') }));
    fireEvent.click(await screen.findByText('pick file'));
    fireEvent.click(within(dialog).getByTestId('tutorial-form-save'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('support.tutorials.created')));
    expect(mutationOf(CREATE_APP_TUTORIAL).mock.calls[0][0]?.variables?.input).toMatchObject({
      title: 'Open the doors',
      topic: 'joining',
      video_url: 'https://ik.imagekit.io/duncit/new.mp4',
      apps: ['venue'],
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('edits a video from its row and keeps the dialog open on a refusal', async () => {
    mutationOf(UPDATE_APP_TUTORIAL).mockRejectedValueOnce(new Error('Title taken'));
    mount();
    fireEvent.click(await screen.findByText('Get paid'));
    const dialog = await screen.findByRole('dialog', { name: en('support.tutorials.editTitle') });
    fireEvent.click(within(dialog).getByTestId('tutorial-form-save'));
    expect(await within(dialog).findByText(en('support.tutorials.saveFailed'))).toBeInTheDocument();
    fireEvent.click(within(dialog).getByTestId('tutorial-form-save'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('support.tutorials.updated')));
    expect(mutationOf(UPDATE_APP_TUTORIAL).mock.calls[1][0]?.variables).toMatchObject({ tutorial_id: 't2', input: { title: 'Get paid', apps: ['venue'] } });
  });

  it('closes without saving, and waits for the topics before showing the form', async () => {
    mount();
    fireEvent.click(screen.getByTestId('app-video-new'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: en('shell.common.cancel') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    answerQuery(APP_TUTORIAL_TOPICS, { loading: true });
    fireEvent.click(screen.getByTestId('app-video-new'));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByTestId('tutorial-form')).toBeNull();
  });

  it('says so when the topics cannot be read, and shows a save under way', async () => {
    answerQuery(APP_TUTORIAL_TOPICS, { error: new Error('down') });
    setMutationBusy(CREATE_APP_TUTORIAL, true);
    mount();
    fireEvent.click(screen.getByTestId('app-video-new'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(en('websiteApp.apps.videos.topicsLoadFailed'))).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: en('shell.common.cancel') })).toBeDisabled();
  });

  it('publishes a draft and takes back a published video', async () => {
    mount();
    fireEvent.click(within(await rowOf('Add your first space')).getByRole('button', { name: `${en('support.tutorials.actionPublish')}: Add your first space` }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('support.tutorials.published')));
    expect(mutationOf(SET_APP_TUTORIAL_STATUS)).toHaveBeenCalledWith({ variables: { tutorial_id: 't1', status: 'PUBLISHED' } });
    fireEvent.click(within(await rowOf('Get paid')).getByRole('button', { name: `${en('support.tutorials.actionUnpublish')}: Get paid` }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('support.tutorials.unpublished')));
    mutationOf(SET_APP_TUTORIAL_STATUS).mockRejectedValueOnce(new Error('nope'));
    fireEvent.click(within(await rowOf('Get paid')).getByRole('button', { name: `${en('support.tutorials.actionUnpublish')}: Get paid` }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en('support.tutorials.statusFailed')));
  });

  it('deletes only after a yes, and says so when it fails', async () => {
    mount();
    const deleteButton = async () => within(await rowOf('Get paid')).getByRole('button', { name: en('shell.common.delete') });
    fireEvent.click(await deleteButton());
    fireEvent.click(within(await confirmDialog()).getByRole('button', { name: en('shell.common.cancel') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mutationOf(DELETE_APP_TUTORIAL)).not.toHaveBeenCalled();
    fireEvent.click(await deleteButton());
    fireEvent.click(within(await confirmDialog()).getByRole('button', { name: en('shell.common.delete') }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('support.tutorials.deleted')));
    expect(mutationOf(DELETE_APP_TUTORIAL)).toHaveBeenCalledWith({ variables: { tutorial_id: 't2' } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    mutationOf(DELETE_APP_TUTORIAL).mockRejectedValueOnce(new Error('nope'));
    fireEvent.click(await deleteButton());
    fireEvent.click(within(await confirmDialog()).getByRole('button', { name: en('shell.common.delete') }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en('support.tutorials.deleteFailed')));
  });

  it("opens a video's subtitles on the Subtitles tab", async () => {
    mount();
    fireEvent.click(within(await rowOf('Get paid')).getByRole('button', { name: en('websiteApp.apps.videos.captions', { title: 'Get paid' }) }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('?selectedtab=captions&video=t2'));
  });
});
