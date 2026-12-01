import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { ConfirmProvider } from '@duncit/dialogs';
import TutorialTopicsPage from '../../src/pages/tutorials/topics/TutorialTopicsPage';
import { CREATE_TUTORIAL_TOPIC, DELETE_TUTORIAL_TOPIC, TUTORIAL_TOPICS_TABLE, UPDATE_TUTORIAL_TOPIC } from '../../src/pages/tutorials/queries';
import { renderWithProviders } from '../testkit';
import { topicsMock } from '../mocks/learnings.mock';

const h = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@duncit/dialogs', async (original) => ({
  ...(await original<object>()),
  notifySuccess: h.success,
  notifyError: h.error,
}));

const ROW = {
  __typename: 'TutorialTopic',
  id: 'topic-1',
  key: 'joining',
  label: 'Joining pods',
  sort_order: 2,
  is_active: true,
  created_at: '2026-11-30T10:00:00.000Z',
};
const table = (): MockedResponse => ({
  request: { query: TUTORIAL_TOPICS_TABLE, variables: () => true },
  result: { data: { tutorialTopicsTable: { __typename: 'TutorialTopicTablePage', total: 1, rows: [ROW] } } },
  maxUsageCount: 20,
});
const records = (query: MockedResponse['request']['query'], field: string, sent: unknown[]): MockedResponse => ({
  request: {
    query,
    variables: (variables) => {
      sent.push(variables);
      return true;
    },
  },
  result: { data: { [field]: field === 'deleteTutorialTopic' ? true : { __typename: 'TutorialTopic', id: 'topic-1' } } },
});
const refuses = (query: MockedResponse['request']['query'], code: string, message: string): MockedResponse => ({
  request: { query, variables: () => true },
  result: { errors: [{ message, extensions: { code } }] as never },
});

const renderPage = (mocks: MockedResponse[] = []) =>
  renderWithProviders(
    <ConfirmProvider>
      <TutorialTopicsPage />
    </ConfirmProvider>,
    { mocks: [table(), topicsMock(), ...mocks] },
  );
const openNew = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'New topic' }));
  return screen.findByTestId('tutorial-topic-form');
};
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));

beforeEach(() => {
  h.success.mockClear();
  h.error.mockClear();
});

describe('TutorialTopicsPage', () => {
  it('adds a topic, with its key in lower case and hidden when switched off', async () => {
    const sent: unknown[] = [];
    renderPage([records(CREATE_TUTORIAL_TOPIC, 'createTutorialTopic', sent)]);
    const form = await openNew();
    type(/^Name/, ' Hosting ');
    type(/^Key/, 'HOSTING-PODS');
    type(/^Order/, '3');
    fireEvent.click(within(form).getByRole('switch', { name: 'Show to members' }));
    save();
    await waitFor(() => expect(h.success).toHaveBeenCalledWith('Topic created'));
    expect(sent).toEqual([{ input: { label: 'Hosting', key: 'hosting-pods', sort_order: 3, is_active: false } }]);
  });

  it('refuses a bad key and a missing name before sending anything', async () => {
    const sent: unknown[] = [];
    renderPage([records(CREATE_TUTORIAL_TOPIC, 'createTutorialTopic', sent)]);
    await openNew();
    type(/^Key/, 'not a key!');
    save();
    expect(await screen.findByText('Give the topic a name.')).toBeInTheDocument();
    expect(screen.getByText('Use lowercase letters, numbers and hyphens.')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('shows that a key is taken, and closes on Cancel', async () => {
    renderPage([refuses(CREATE_TUTORIAL_TOPIC, 'CONFLICT', 'A topic with that key already exists')]);
    await openNew();
    type(/^Name/, 'Joining');
    type(/^Key/, 'joining');
    save();
    expect(await screen.findByText('A topic with that key already exists')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByTestId('tutorial-topic-form')).toBeNull());
  });

  it('edits a topic with what it holds', async () => {
    const sent: unknown[] = [];
    renderPage([records(UPDATE_TUTORIAL_TOPIC, 'updateTutorialTopic', sent)]);
    fireEvent.click(await screen.findByTestId('row-action-edit'));
    await screen.findByTestId('tutorial-topic-form');
    expect(screen.getByLabelText(/^Key/)).toHaveValue('joining');
    type(/^Name/, 'Joining a pod');
    save();
    await waitFor(() => expect(h.success).toHaveBeenCalledWith('Topic updated'));
    expect(sent).toEqual([{ topic_id: 'topic-1', input: { label: 'Joining a pod', key: 'joining', sort_order: 2, is_active: true } }]);
  });

  it('deletes after a yes, and not before', async () => {
    const sent: unknown[] = [];
    renderPage([records(DELETE_TUTORIAL_TOPIC, 'deleteTutorialTopic', sent)]);
    fireEvent.click(await screen.findByTestId('row-action-delete'));
    fireEvent.click(await screen.findByTestId('confirm-dialog-cancel'));
    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).toBeNull());
    expect(sent).toEqual([]);
    fireEvent.click(screen.getByTestId('row-action-delete'));
    fireEvent.click(await screen.findByTestId('confirm-dialog-confirm'));
    await waitFor(() => expect(h.success).toHaveBeenCalledWith('Topic deleted'));
    expect(sent).toEqual([{ topic_id: 'topic-1' }]);
  });

  it('says why a topic in use cannot go', async () => {
    renderPage([refuses(DELETE_TUTORIAL_TOPIC, 'CONFLICT', 'This topic still has tutorials. Move them to another topic first.')]);
    fireEvent.click(await screen.findByTestId('row-action-delete'));
    fireEvent.click(await screen.findByTestId('confirm-dialog-confirm'));
    await waitFor(() => expect(h.error).toHaveBeenCalledWith('This topic still has tutorials. Move them to another topic first.'));
  });
});
