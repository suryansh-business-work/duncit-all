import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';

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
  useDateFormat: () => ({ formatDateTime: (d: string) => `fmt:${d}` }),
}));

import PublishGuardTab from '../../src/pages/social-accounts-page/publish-guard/PublishGuardTab';
import {
  SAVE_SOCIAL_PUBLISH_GUARD,
  SET_SOCIAL_PUBLISHING_STOPPED,
  SOCIAL_PUBLISH_GUARD,
  type SocialPublishGuard,
} from '../../src/pages/social-accounts-page/publish-guard/publishGuard.queries';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const guard = (over: Partial<SocialPublishGuard> = {}): SocialPublishGuard & { __typename: string } => ({
  __typename: 'SocialPublishGuard',
  stopped: false,
  stop_reason: '',
  stopped_by_name: '',
  stopped_at: null,
  daily_limit: 25,
  min_interval_minutes: 0,
  duplicate_window_days: 14,
  caption_similarity: 90,
  updated_by_name: '',
  updated_at: null,
  ...over,
});
const STOPPED = { stopped: true, stop_reason: 'Wrong prices', stopped_by_name: 'Asha K', stopped_at: '2026-12-11T09:00:00.000Z' };

const read = (value: ReturnType<typeof guard>): MockedResponse => ({ request: { query: SOCIAL_PUBLISH_GUARD }, result: { data: { socialPublishGuard: value } } });
const stopMock = (stopped: boolean, reason: string | null, value: ReturnType<typeof guard>): MockedResponse => ({
  request: { query: SET_SOCIAL_PUBLISHING_STOPPED, variables: { stopped, reason } },
  result: { data: { setSocialPublishingStopped: value } },
});
const LIMITS = { daily_limit: 10, min_interval_minutes: 0, duplicate_window_days: 14, caption_similarity: 90 };
const saveMock = (result: MockedResponse['result']): MockedResponse => ({ request: { query: SAVE_SOCIAL_PUBLISH_GUARD, variables: { input: LIMITS } }, result });

const renderTab = (mocks: MockedResponse[]) => renderWithProviders(<PublishGuardTab />, { mocks });

beforeEach(() => {
  dialogsMock.notify.mockReset();
  dialogsMock.confirm.mockReset();
  userCtx.roles = ['MARKETING_MANAGER'];
});

describe('PublishGuardTab', () => {
  it('shows the progress bar while it reads, then the stop and the limits', async () => {
    renderTab([read(guard())]);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(await screen.findByTestId('publish-guard-stop-form')).toBeInTheDocument();
    expect(screen.getByTestId('publish-guard-daily_limit')).toHaveValue(25);
    expect(screen.getByRole('heading', { name: t('marketing.socialGuard.stopHeading') })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: t('marketing.socialGuard.limitsHeading') })).toBeInTheDocument();
  });

  it('says why it could not read the guard', async () => {
    renderTab([{ request: { query: SOCIAL_PUBLISH_GUARD }, result: { errors: [new GraphQLError('Access Denied')] } }]);
    expect(await screen.findByText('Access Denied')).toBeInTheDocument();
    expect(screen.queryByTestId('publish-guard-form')).not.toBeInTheDocument();
  });

  it.each([[['MARKETING_EDITOR']], [null]])('is read-only for roles %j', async (roles) => {
    userCtx.roles = roles;
    renderTab([read(guard())]);
    expect(await screen.findByTestId('publish-guard-running')).toBeInTheDocument();
    expect(screen.getByTestId('publish-guard-read-only')).toBeInTheDocument();
    expect(screen.queryByTestId('publish-guard-save')).not.toBeInTheDocument();
  });

  it('stops publishing after the manager confirms, and shows it stopped', async () => {
    dialogsMock.confirm.mockResolvedValue(true);
    renderTab([read(guard()), stopMock(true, 'Wrong prices', guard(STOPPED)), read(guard(STOPPED))]);
    fireEvent.change(await screen.findByTestId('publish-guard-reason'), { target: { value: 'Wrong prices' } });
    fireEvent.click(screen.getByTestId('publish-guard-stop'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith(t('marketing.socialGuard.stoppedDone'), 'success'));
    expect(dialogsMock.confirm).toHaveBeenCalledWith({
      title: t('marketing.socialGuard.stopTitle'),
      message: t('marketing.socialGuard.stopBody'),
      confirmLabel: t('marketing.socialGuard.stop'),
      destructive: true,
    });
    expect(await screen.findByTestId('publish-guard-stopped')).toHaveTextContent(t('marketing.socialGuard.stoppedBody', { vars: { reason: 'Wrong prices' } }));
  });

  it('does nothing when the manager does not confirm', async () => {
    dialogsMock.confirm.mockResolvedValue(false);
    renderTab([read(guard())]);
    fireEvent.change(await screen.findByTestId('publish-guard-reason'), { target: { value: 'Wrong prices' } });
    fireEvent.click(screen.getByTestId('publish-guard-stop'));
    await waitFor(() => expect(dialogsMock.confirm).toHaveBeenCalled());
    expect(dialogsMock.notify).not.toHaveBeenCalled();
  });

  it('starts publishing again after the manager confirms', async () => {
    dialogsMock.confirm.mockResolvedValue(true);
    renderTab([read(guard(STOPPED)), stopMock(false, null, guard()), read(guard())]);
    fireEvent.click(await screen.findByTestId('publish-guard-start'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith(t('marketing.socialGuard.startedDone'), 'success'));
    expect(dialogsMock.confirm).toHaveBeenCalledWith(expect.objectContaining({ title: t('marketing.socialGuard.startTitle'), destructive: false }));
    expect(await screen.findByTestId('publish-guard-stop-form')).toBeInTheDocument();
  });

  it('saves the limits, and shows the refusal as the server worded it', async () => {
    renderTab([read(guard()), saveMock({ data: { saveSocialPublishGuard: guard({ daily_limit: 10 }) } }), read(guard({ daily_limit: 10 })), saveMock({ errors: [new GraphQLError('daily_limit: Too big')] })]);
    fireEvent.change(await screen.findByTestId('publish-guard-daily_limit'), { target: { value: '10' } });
    fireEvent.click(screen.getByTestId('publish-guard-save'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith(t('marketing.socialGuard.saved'), 'success'));
    fireEvent.click(screen.getByTestId('publish-guard-save'));
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('daily_limit: Too big', 'error'));
  });
});
