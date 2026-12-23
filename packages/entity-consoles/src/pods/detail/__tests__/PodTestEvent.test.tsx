import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { PUBLIC_APP_SETTINGS } from '@duncit/app-settings';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { PodTestEventAction, PodTestEventBanner, SET_POD_TEST_EVENT } from '../PodTestEvent';

const session = vi.hoisted(() => ({ roles: ['SUPER_ADMIN'] as string[] }));
vi.mock('@duncit/user-context', () => ({
  useUserData: () => ({ user: { roles: session.roles } }),
}));

const settingsMock = (): MockedResponse => ({
  request: { query: PUBLIC_APP_SETTINGS },
  maxUsageCount: Number.POSITIVE_INFINITY,
  result: {
    data: {
      publicAppSettings: {
        __typename: 'PublicAppSettings',
        date_format: 'dd/MM/yyyy',
        time_format: 'HH:mm',
        time_zone: 'Asia/Kolkata',
        time_source: 'SERVER',
        custom_time: null,
        custom_time_set_at: null,
        server_time: '2026-01-01T00:00:00.000Z',
        min_signup_age: 13,
        draft_retention_days: 30,
        happening_nearby_days: 7,
      },
    },
  },
});

const request = (isTest: boolean) => ({ query: SET_POD_TEST_EVENT, variables: { id: 'pod-1', isTest } });
const saved = (isTest: boolean): MockedResponse => ({
  request: request(isTest),
  result: { data: { setPodTestEvent: { __typename: 'Pod', id: 'pod-1', is_test: isTest } } },
});

const mount = (isTest: boolean, mocks: MockedResponse[] = []) =>
  renderWithProviders(<PodTestEventAction podId="pod-1" podTitle="Test Nook Pod" isTest={isTest} />, {
    mocks: [settingsMock(), ...mocks],
  });
const answerDialog = async (name: string) =>
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));

describe('PodTestEventAction', () => {
  beforeEach(() => {
    session.roles = ['SUPER_ADMIN'];
  });

  it('renders nothing for a viewer the server would refuse', () => {
    session.roles = ['ALL_VENUES_ACCESS'];
    const { container } = mount(false);
    expect(container.querySelector('button')).toBeNull();
  });

  it('marks a pod as a test event after saying what that changes', async () => {
    mount(false, [saved(true)]);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as test event' }));
    expect(await screen.findByText(/"Test Nook Pod" will stop counting/)).toBeInTheDocument();
    await answerDialog('Mark as test event');
    expect(await screen.findByText('Pod marked as a test event.')).toBeInTheDocument();
  });

  it('marks a test event as a real one again', async () => {
    mount(true, [saved(false)]);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as real event' }));
    expect(await screen.findByText('Mark this pod as a real event?')).toBeInTheDocument();
    await answerDialog('Mark as real event');
    expect(await screen.findByText('Pod marked as a real event.')).toBeInTheDocument();
  });

  it('changes nothing when the question is cancelled', async () => {
    mount(false);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as test event' }));
    await answerDialog('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByText(/Pod marked|Could not/)).not.toBeInTheDocument();
  });

  it.each([
    ['Pod not found', 'Pod not found'],
    ['', 'Could not change this pod. Please try again.'],
  ])('says why it failed (server said "%s")', async (message, shown) => {
    mount(false, [{ request: request(true), error: new Error(message) }]);
    fireEvent.click(screen.getByRole('button', { name: 'Mark as test event' }));
    await answerDialog('Mark as test event');
    expect(await screen.findByText(shown)).toBeInTheDocument();
  });
});

describe('PodTestEventBanner', () => {
  it('shows on a test event only', () => {
    const { unmount } = renderWithProviders(<PodTestEventBanner isTest />, { mocks: [settingsMock()] });
    expect(screen.getByText('This is a test event. No venue or club figure counts it.')).toBeInTheDocument();
    unmount();
    renderWithProviders(<PodTestEventBanner isTest={false} />, { mocks: [settingsMock()] });
    expect(screen.queryByText(/test event/)).not.toBeInTheDocument();
  });
});
