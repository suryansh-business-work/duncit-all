import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';
import { makeSocialAccount } from '../mocks';
import { __setTableRows } from './table-mock';

vi.mock('@duncit/table', () => import('./table-mock'));
const dialogsMock = vi.hoisted(() => ({ notify: vi.fn(), confirm: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: dialogsMock.notify,
  useConfirm: () => dialogsMock.confirm,
}));
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] | null }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: userCtx.roles ? { user_id: 'u1', roles: userCtx.roles } : null }),
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date | string) => `fmt:${String(d)}` }),
}));

import ManualTasksTab from '../../src/pages/social-accounts-page/manual-tasks/ManualTasksTab';
import {
  CREATE_SOCIAL_MANUAL_TASK,
  DELETE_SOCIAL_MANUAL_TASK,
  SET_SOCIAL_MANUAL_TASK_STATUS,
  type SocialManualTask,
} from '../../src/pages/social-accounts-page/manual-tasks/manualTasks.queries';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const ig = makeSocialAccount({ id: 'ig1', provider: 'FACEBOOK', platform: 'INSTAGRAM', name: 'Duncit IG' });

const task = (over: Partial<SocialManualTask> = {}): SocialManualTask & { __typename: string } => ({
  __typename: 'SocialManualTask',
  id: 't1',
  account_id: 'ig1',
  account_name: 'Duncit IG',
  action: 'ADD_TO_HIGHLIGHT',
  highlight: 'Workshops',
  permalink: 'https://www.instagram.com/stories/duncit/1/',
  instructions: 'Use the June story',
  status: 'OPEN',
  created_by_name: 'Asha K',
  created_at: '2026-12-10T10:00:00.000Z',
  closed_by_name: '',
  closed_at: null,
  note: '',
  ...over,
});

const refused = (message: string) => ({ result: { errors: [new GraphQLError(message)] } });
const input = { account_id: 'ig1', action: 'ADD_TO_HIGHLIGHT', highlight: 'Events', permalink: '', instructions: '' };
const createMock = (result: MockedResponse['result']): MockedResponse => ({ request: { query: CREATE_SOCIAL_MANUAL_TASK, variables: { input } }, result });
const statusMock = (status: string, note: string | null, result: MockedResponse['result']): MockedResponse => ({
  request: { query: SET_SOCIAL_MANUAL_TASK_STATUS, variables: { id: 't1', status, note } },
  result,
});
const deleteMock = (result: MockedResponse['result']): MockedResponse => ({ request: { query: DELETE_SOCIAL_MANUAL_TASK, variables: { id: 't1' } }, result });

const renderTab = (mocks: MockedResponse[] = []) => renderWithProviders(<ManualTasksTab accounts={[ig]} />, { mocks });
const dialog = () => screen.findByRole('dialog');

beforeEach(() => {
  dialogsMock.notify.mockReset();
  dialogsMock.confirm.mockReset();
  userCtx.roles = ['MARKETING_MANAGER'];
  __setTableRows([task(), task({ id: 't2', action: 'OTHER', highlight: '', status: 'DONE' })]);
});

describe('ManualTasksTab', () => {
  it('lists each task with what to do, the account, its state and who wrote it', async () => {
    renderTab();
    const rows = await screen.findAllByTestId('table-row');
    expect(within(rows[0]).getByTestId('cell-action')).toHaveTextContent(`${t('marketing.socialTasks.actionAdd')} · Workshops`);
    expect(within(rows[0]).getByTestId('cell-account_name')).toHaveTextContent('Duncit IG');
    expect(within(rows[0]).getByTestId('cell-status')).toHaveTextContent(t('marketing.socialTasks.statusOpen'));
    expect(within(rows[0]).getByTestId('cell-created_by_name')).toHaveTextContent('Asha K');
    expect(within(rows[1]).getByTestId('cell-action')).toHaveTextContent(t('marketing.socialTasks.actionOther'));
    expect(within(rows[1]).getByTestId('cell-status')).toHaveTextContent(t('marketing.socialTasks.statusDone'));
  });

  it('adds a task and says so, or shows why the server refused it', async () => {
    renderTab([createMock(refused('account_id: pick one of the connected Instagram accounts').result), createMock({ data: { createSocialManualTask: task({ highlight: 'Events' }) } })]);
    fireEvent.click(await screen.findByTestId('manual-task-new'));
    const box = within(await dialog());
    expect(box.getByText(t('marketing.socialTasks.titleNew'))).toBeInTheDocument();
    fireEvent.change(box.getByTestId('manual-task-highlight'), { target: { value: 'Events' } });
    fireEvent.click(box.getByTestId('manual-task-save'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('account_id: pick one of the connected Instagram accounts', 'error'));
    fireEvent.click(box.getByTestId('manual-task-save'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith(t('marketing.socialTasks.created'), 'success'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('opens a task with its details and marks it done with the note', async () => {
    renderTab([statusMock('DONE', 'Added', { data: { setSocialManualTaskStatus: task({ status: 'DONE', note: 'Added' }) } })]);
    fireEvent.click(await screen.findByText('rowclick-0'));
    const box = within(await dialog());
    expect(box.getByText('Use the June story')).toBeInTheDocument();
    expect(box.getByText('Asha K · fmt:2026-12-10T10:00:00.000Z')).toBeInTheDocument();
    const link = box.getByRole('link', { name: t('marketing.socialTasks.openOnInstagram') });
    expect(link).toHaveAttribute('href', 'https://www.instagram.com/stories/duncit/1/');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    fireEvent.change(box.getByTestId('manual-task-note'), { target: { value: 'Added' } });
    fireEvent.click(box.getByTestId('manual-task-done'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith(t('marketing.socialTasks.updated'), 'success'));
  });

  it('skips a task without a note, sending none, and shows a refusal', async () => {
    renderTab([statusMock('SKIPPED', null, refused('Task not found').result)]);
    fireEvent.click(await screen.findByText('rowclick-0'));
    const box = within(await dialog());
    fireEvent.click(box.getByTestId('manual-task-skip'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Task not found', 'error'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows who closed a task and why, without a link when there is none', async () => {
    __setTableRows([task({ status: 'DONE', permalink: '', closed_by_name: 'Ravi K', closed_at: '2026-12-11T09:00:00.000Z', note: 'Done on the phone' })]);
    renderTab();
    fireEvent.click(await screen.findByText('rowclick-0'));
    const box = within(await dialog());
    expect(box.getByText('Ravi K · fmt:2026-12-11T09:00:00.000Z')).toBeInTheDocument();
    expect(box.getByText('Done on the phone')).toBeInTheDocument();
    expect(box.queryByRole('link')).not.toBeInTheDocument();
    expect(box.getByTestId('manual-task-reopen')).toBeInTheDocument();
  });

  it('deletes a task only once confirmed, and shows a refusal', async () => {
    renderTab([deleteMock(refused('Task not found').result), deleteMock({ data: { deleteSocialManualTask: true } })]);
    fireEvent.click(await screen.findByText('rowclick-0'));
    const box = within(await dialog());
    dialogsMock.confirm.mockResolvedValueOnce(false);
    fireEvent.click(box.getByTestId('manual-task-delete'));
    await waitFor(() =>
      expect(dialogsMock.confirm).toHaveBeenCalledWith({
        title: t('marketing.socialTasks.deleteTitle'),
        message: t('marketing.socialTasks.deleteBody'),
        confirmLabel: t('shell.common.delete'),
        destructive: true,
      })
    );
    expect(dialogsMock.notify).not.toHaveBeenCalled();
    dialogsMock.confirm.mockResolvedValue(true);
    fireEvent.click(box.getByTestId('manual-task-delete'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Task not found', 'error'));
    fireEvent.click(box.getByTestId('manual-task-delete'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith(t('marketing.socialTasks.deleted'), 'success'));
  });

  it.each([[['MARKETING_EDITOR']], [null]])('offers no Delete to roles %p, and closes on Escape', async (roles) => {
    userCtx.roles = roles;
    renderTab();
    fireEvent.click(await screen.findByText('rowclick-0'));
    const box = within(await dialog());
    expect(box.queryByTestId('manual-task-delete')).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
