/**
 * Callback hooks: add (secret shown once), edit, test, delete behind a
 * confirm, and the deliveries table with retry.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';

import CallbackHooksPanel from '../src/hooks/CallbackHooksPanel';
import {
  DELETE_ONBOARDING_CALLBACK_HOOK,
  ONBOARDING_API_CATALOGUE,
  ONBOARDING_CALLBACK_HOOKS,
  ONBOARDING_DELIVERIES_TABLE,
  RETRY_ONBOARDING_DELIVERY,
  SAVE_ONBOARDING_CALLBACK_HOOK,
  TEST_ONBOARDING_CALLBACK_HOOK,
} from '../src/queries';
import { answerQuery, mutationOf, resetApollo } from './hooks-mock';
import { catalogue, delivery, hook } from './fixtures';
import { formatDateTime, tableFetchCalls, tableRows } from './module-mocks';
import { en, renderWithProviders } from './testkit';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('./hooks-mock')).hooks,
}));
vi.mock('@duncit/table', async () => (await import('./module-mocks')).tableModule);
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));
vi.mock('@duncit/app-settings', async (importOriginal) => {
  const { formatDateTime: format } = await import('./module-mocks');
  return { ...(await importOriginal<typeof import('@duncit/app-settings')>()), useDateFormat: () => ({ formatDateTime: format }) };
});

const ns = 'onboardingIntegrations.hooks';

const mount = (hooks = [hook()]) => {
  answerQuery(ONBOARDING_CALLBACK_HOOKS, { data: { onboardingCallbackHooks: hooks } });
  answerQuery(ONBOARDING_API_CATALOGUE, { data: { onboardingApiCatalogue: catalogue() } });
  renderWithProviders(<CallbackHooksPanel />);
};

beforeEach(() => {
  resetApollo();
  tableRows.current = [];
  tableFetchCalls.length = 0;
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
});

describe('CallbackHooksPanel', () => {
  it('explains how each POST is signed, and lists hooks with their events and secret hint', () => {
    mount([hook(), hook({ id: 'h2', name: 'Paused', enabled: false })]);
    expect(screen.getByText(en(`${ns}.signing`, { signature: 'x-duncit-signature', idempotency: 'x-duncit-idempotency-key' }))).toBeInTheDocument();
    const card = within(screen.getByTestId('hook-h1'));
    expect(card.getByText('https://hooks.partner.example/duncit')).toBeInTheDocument();
    expect(card.getByText(en('onboardingIntegrations.events.meeting_booked'))).toBeInTheDocument();
    expect(card.getByText(en(`${ns}.secret`, { hint: 'a1b2' }))).toBeInTheDocument();
    expect(within(screen.getByTestId('hook-h2')).getByText(en('onboardingIntegrations.health.off'))).toBeInTheDocument();
  });

  it('says when there is no hook yet', () => {
    mount([]);
    expect(screen.getByText(en(`${ns}.none`))).toBeInTheDocument();
  });

  it('draws nothing while loading, and offers no event before the catalogue arrives', async () => {
    answerQuery(ONBOARDING_CALLBACK_HOOKS, { loading: true });
    const loading = renderWithProviders(<CallbackHooksPanel />);
    expect(screen.queryByTestId('add-hook')).toBeNull();
    loading.unmount();

    answerQuery(ONBOARDING_CALLBACK_HOOKS, { data: { onboardingCallbackHooks: [] } });
    renderWithProviders(<CallbackHooksPanel />);
    fireEvent.click(screen.getByTestId('add-hook'));
    expect(within(screen.getByTestId('callback-hook-form')).queryAllByRole('checkbox')).toHaveLength(0);
    fireEvent.keyDown(screen.getByTestId('callback-hook-form'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('callback-hook-form')).toBeNull());
  });

  it('closes the signing-secret dialog once it is copied', async () => {
    mutationOf(SAVE_ONBOARDING_CALLBACK_HOOK).mockResolvedValue({ data: { saveOnboardingCallbackHook: { secret: 'whsec_abc', hook: hook() } } });
    mount();
    fireEvent.click(screen.getByTestId('hook-edit-h1'));
    fireEvent.click(screen.getByTestId('hook-submit'));
    fireEvent.click(await screen.findByTestId('oi-reveal-done'));
    await waitFor(() => expect(screen.queryByTestId('oi-revealed-value')).toBeNull());
  });

  it('says saved when the server sends no hook data back', async () => {
    mutationOf(SAVE_ONBOARDING_CALLBACK_HOOK).mockResolvedValue({ data: undefined });
    mount();
    fireEvent.click(screen.getByTestId('hook-edit-h1'));
    fireEvent.click(screen.getByTestId('hook-submit'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('onboardingIntegrations.saved')));
  });

  it('adds a hook and shows its signing secret once', async () => {
    mutationOf(SAVE_ONBOARDING_CALLBACK_HOOK).mockResolvedValue({ data: { saveOnboardingCallbackHook: { secret: 'whsec_abc', hook: hook() } } });
    mount([]);
    fireEvent.click(screen.getByTestId('add-hook'));
    expect(screen.getByText(en('onboardingIntegrations.hookForm.titleNew'))).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('hook-name'), { target: { value: 'Partner hook' } });
    fireEvent.change(screen.getByTestId('hook-url'), { target: { value: 'https://hooks.partner.example/duncit' } });
    fireEvent.click(screen.getByTestId('hook-event-onboarding.meeting.cancelled'));
    fireEvent.click(screen.getByTestId('hook-submit'));
    expect(await screen.findByTestId('oi-revealed-value')).toHaveTextContent('whsec_abc');
    expect(screen.getByText(en('onboardingIntegrations.keyReveal.secretWarning'))).toBeInTheDocument();
    expect(mutationOf(SAVE_ONBOARDING_CALLBACK_HOOK)).toHaveBeenCalledWith({
      variables: { input: { name: 'Partner hook', url: 'https://hooks.partner.example/duncit', events: ['onboarding.meeting.cancelled'], enabled: true, id: undefined } },
    });
  });

  it('edits a hook by its id, and an edit returns no secret', async () => {
    mutationOf(SAVE_ONBOARDING_CALLBACK_HOOK).mockResolvedValue({ data: { saveOnboardingCallbackHook: { secret: null, hook: hook() } } });
    mount();
    fireEvent.click(screen.getByTestId('hook-edit-h1'));
    expect(screen.getByText(en('onboardingIntegrations.hookForm.titleEdit'))).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('hook-name'), { target: { value: 'Renamed' } });
    fireEvent.click(screen.getByTestId('hook-submit'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('onboardingIntegrations.saved')));
    expect(mutationOf(SAVE_ONBOARDING_CALLBACK_HOOK).mock.calls[0][0]?.variables).toMatchObject({ input: { id: 'h1', name: 'Renamed' } });
    expect(screen.queryByTestId('oi-revealed-value')).toBeNull();
  });

  it('keeps the form open and says why a save failed', async () => {
    mutationOf(SAVE_ONBOARDING_CALLBACK_HOOK).mockRejectedValue(new Error('The callback URL points at a private address'));
    mount();
    fireEvent.click(screen.getByTestId('hook-edit-h1'));
    fireEvent.click(screen.getByTestId('hook-submit'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('The callback URL points at a private address'));
    expect(screen.getByTestId('callback-hook-form')).toBeInTheDocument();
    fireEvent.click(screen.getByText(en('onboardingIntegrations.cancel')));
    await waitFor(() => expect(screen.queryByTestId('callback-hook-form')).toBeNull());
  });

  it('reports a test that the endpoint answered, one it refused, and one that never went out', async () => {
    mutationOf(TEST_ONBOARDING_CALLBACK_HOOK)
      .mockResolvedValueOnce({ data: { testOnboardingCallbackHook: delivery({ status: 'SUCCESS', last_error: '' }) } })
      .mockResolvedValueOnce({ data: { testOnboardingCallbackHook: delivery({ status: 'FAILED', last_error: 'HTTP 404' }) } })
      .mockRejectedValueOnce(new Error('Hook is switched off'))
      .mockResolvedValueOnce({ data: undefined });
    mount();
    const before = tableFetchCalls.length;
    fireEvent.click(screen.getByTestId('hook-test-h1'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en(`${ns}.testOk`)));
    fireEvent.click(screen.getByTestId('hook-test-h1'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en(`${ns}.testFailed`, { error: 'HTTP 404' })));
    fireEvent.click(screen.getByTestId('hook-test-h1'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en(`${ns}.testFailed`, { error: 'Hook is switched off' })));
    fireEvent.click(screen.getByTestId('hook-test-h1'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en(`${ns}.testFailed`, { error: '' })));
    expect(mutationOf(TEST_ONBOARDING_CALLBACK_HOOK)).toHaveBeenCalledWith({ variables: { id: 'h1' } });
    // Each test reloads the deliveries so the new attempt shows.
    await waitFor(() => expect(tableFetchCalls.length).toBeGreaterThan(before));
  });

  it('deletes a hook only after the confirm', async () => {
    mutationOf(DELETE_ONBOARDING_CALLBACK_HOOK).mockResolvedValueOnce({ data: { deleteOnboardingCallbackHook: true } }).mockRejectedValueOnce({});
    mount();
    fireEvent.click(screen.getByTestId('hook-delete-h1'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mutationOf(DELETE_ONBOARDING_CALLBACK_HOOK)).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('hook-delete-h1'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: en(`${ns}.delete`) }));
    await waitFor(() => expect(mutationOf(DELETE_ONBOARDING_CALLBACK_HOOK)).toHaveBeenCalledWith({ variables: { id: 'h1' } }));
    expect(notifySuccess).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('hook-delete-h1'));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: en(`${ns}.delete`) }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en('onboardingIntegrations.saveFailed')));
  });
});

describe('deliveries table', () => {
  it('reads onboardingDeliveriesTable and filters by the real channels, events and statuses', () => {
    mount();
    expect(tableFetchCalls[0].slice(1, 3)).toEqual([ONBOARDING_DELIVERIES_TABLE, 'onboardingDeliveriesTable']);
    expect(screen.getByTestId('table-onboarding-deliveries')).toHaveAccessibleName(en('onboardingIntegrations.deliveries.search'));
    expect(screen.getByTestId('table-filters')).toHaveTextContent(
      'channel:WEBHOOK|OPENWA;event:onboarding.meeting.booked|onboarding.meeting.cancelled;status:PENDING|SUCCESS|FAILED|DEAD',
    );
  });

  it('shows each delivery, offers retry on anything not delivered, and says how the retry went', async () => {
    tableRows.current = [delivery(), delivery({ id: 'd2', status: 'SUCCESS', channel: 'OPENWA', last_error: '', created_at: null })];
    mutationOf(RETRY_ONBOARDING_DELIVERY).mockResolvedValueOnce({ data: {} }).mockRejectedValueOnce(new Error('Already delivered')).mockRejectedValueOnce({});
    mount();
    expect(screen.getByTestId('cell-d1-created_at')).toHaveTextContent(formatDateTime('2026-12-07T09:00:00.000Z'));
    expect(screen.getByTestId('cell-d1-status')).toHaveTextContent(en('onboardingIntegrations.deliveries.statuses.FAILED'));
    // The plain value the table sorts, searches and exports by, not just the chip.
    expect(screen.getByTestId('cell-d1-status')).toHaveAttribute('data-value', en('onboardingIntegrations.deliveries.statuses.FAILED'));
    expect(screen.getByTestId('cell-d1-attempts')).toHaveTextContent('2');
    expect(screen.getByTestId('cell-d1-event')).toHaveTextContent(en('onboardingIntegrations.events.meeting_booked'));
    expect(screen.getByTestId('cell-d2-channel')).toHaveTextContent('OpenWA');
    expect(screen.getByTestId('cell-d2-created_at')).toHaveTextContent('');
    expect(screen.queryByTestId('retry-d2')).toBeNull();

    fireEvent.click(screen.getByTestId('retry-d1'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('onboardingIntegrations.deliveries.retried')));
    expect(mutationOf(RETRY_ONBOARDING_DELIVERY)).toHaveBeenCalledWith({ variables: { id: 'd1' } });
    fireEvent.click(screen.getByTestId('retry-d1'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Already delivered'));
    fireEvent.click(screen.getByTestId('retry-d1'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en('onboardingIntegrations.deliveries.retryFailed')));
  });
});
