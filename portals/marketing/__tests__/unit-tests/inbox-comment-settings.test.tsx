import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../testkit';
import { commentSettingsErrorMock, commentSettingsInputOf, commentSettingsMock, makeAutomation, makeCommentSettings, makeInboxAccount, updateCommentSettingsErrorMock, updateCommentSettingsMock } from '../mocks';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: dialogsMock.notify,
}));
const userCtx = vi.hoisted(() => ({ value: null as { user: { user_id: string; roles: string[] } | null } | null }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => userCtx.value,
}));

import CommentSettingsDialog from '../../src/pages/inbox-page/CommentSettingsDialog';
import { AUTOMATION_STATES, REASON_LABEL, STATE_FILTER_LABEL, automationLabel } from '../../src/pages/inbox-page/comment-copy';
import { canChangeCommentSettings, canDeleteComments } from '../../src/pages/inbox-page/roles';

const renderDialog = (mocks: MockedResponse[]) => {
  const onClose = vi.fn();
  renderWithProviders(<CommentSettingsDialog accounts={[makeInboxAccount()]} onClose={onClose} />, { mocks });
  return onClose;
};

beforeEach(() => {
  userCtx.value = { user: { user_id: 'u1', roles: ['MARKETING_MANAGER'] } };
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('CommentSettingsDialog', () => {
  it('shows the rules with what they did last week, and closes', async () => {
    const onClose = renderDialog([commentSettingsMock()]);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(await screen.findByTestId('comment-settings-stats')).toHaveTextContent('Last 7 daysReplied: 12Deleted: 3Waiting for approval: 2Left for a person: 40Failed: 1');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('saves, says so, and starts clean from what was saved', async () => {
    const before = makeCommentSettings();
    const after = makeCommentSettings({ enabled: true, enabled_at: '2026-12-01T09:00:00.000Z' });
    renderDialog([commentSettingsMock(before), updateCommentSettingsMock(commentSettingsInputOf(after), after), commentSettingsMock(after)]);
    fireEvent.click(await screen.findByLabelText('Automation on'));
    await waitFor(() => expect(screen.getByTestId('comment-settings-save')).toBeEnabled());
    fireEvent.click(screen.getByTestId('comment-settings-save'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Comment settings saved.', 'success'));
    await waitFor(() => expect(screen.getByTestId('comment-settings-save')).toBeDisabled());
    expect(screen.getByLabelText('Automation on')).toBeChecked();
  });

  it('keeps what was typed when the server refuses, and says why', async () => {
    const before = makeCommentSettings();
    renderDialog([commentSettingsMock(before), updateCommentSettingsErrorMock(commentSettingsInputOf({ ...before, enabled: true }), 'account_ids: an account is not connected any more')]);
    fireEvent.click(await screen.findByLabelText('Automation on'));
    await waitFor(() => expect(screen.getByTestId('comment-settings-save')).toBeEnabled());
    fireEvent.click(screen.getByTestId('comment-settings-save'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('account_ids: an account is not connected any more', 'error'));
    expect(screen.getByLabelText('Automation on')).toBeChecked();
  });

  it('is only read by an editor, and says when it cannot be read at all', async () => {
    userCtx.value = { user: { user_id: 'u1', roles: ['MARKETING_EDITOR'] } };
    renderDialog([commentSettingsMock()]);
    expect(await screen.findByTestId('comment-settings-read-only')).toBeInTheDocument();
  });

  it('says why when the settings cannot be read', async () => {
    userCtx.value = { user: null };
    renderDialog([commentSettingsErrorMock('Settings down')]);
    expect(await screen.findByText('Settings down')).toBeInTheDocument();
    expect(screen.queryByTestId('comment-settings-form')).not.toBeInTheDocument();
  });
});

describe('what the automation did, in words', () => {
  it('tells a reply from a delete while it waits and once it is done', () => {
    expect(automationLabel(makeAutomation({ action: 'REPLY', state: 'DONE' }))).toBe('marketing.comments.autoReplied');
    expect(automationLabel(makeAutomation({ action: 'DELETE', state: 'DONE' }))).toBe('marketing.comments.autoDeleted');
    expect(automationLabel(makeAutomation({ action: 'REPLY', state: 'SCHEDULED' }))).toBe('marketing.comments.replyScheduled');
    expect(automationLabel(makeAutomation({ action: 'DELETE', state: 'SCHEDULED' }))).toBe('marketing.comments.deleteScheduled');
    expect(automationLabel(makeAutomation({ action: 'DELETE', state: 'FAILED' }))).toBe('marketing.comments.failed');
    expect(automationLabel(makeAutomation({ action: 'NONE', state: 'SKIPPED' }))).toBe('marketing.comments.leftForPerson');
  });

  it('has a filter word for every state and one for every reason', () => {
    expect(AUTOMATION_STATES.map((state) => STATE_FILTER_LABEL[state]).filter(Boolean)).toHaveLength(7);
    expect(new Set(Object.values(REASON_LABEL)).size).toBe(14);
  });
});

describe('who may do what', () => {
  it('lets managers delete, and only the marketing manager and super admin change the automation', () => {
    expect(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR'].map((role) => canDeleteComments([role]))).toEqual([true, true, true, false]);
    expect(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR'].map((role) => canChangeCommentSettings([role]))).toEqual([true, false, true, false]);
    expect(canDeleteComments(null)).toBe(false);
    expect(canChangeCommentSettings(null)).toBe(false);
  });
});
