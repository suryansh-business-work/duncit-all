/**
 * Integrations: built-in channels and partner API clients — switch on/off,
 * create (key shown once), rotate and revoke behind a confirm.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';

import IntegrationsPanel from '../src/integrations/IntegrationsPanel';
import {
  CREATE_ONBOARDING_API_CLIENT,
  ONBOARDING_API_CATALOGUE,
  ONBOARDING_INTEGRATIONS,
  REVOKE_ONBOARDING_API_CLIENT,
  ROTATE_ONBOARDING_API_KEY,
  UPDATE_ONBOARDING_INTEGRATION,
} from '../src/queries';
import type { Integration } from '../src/types';
import { answerQuery, mutationOf, mutationOptions, resetApollo } from './hooks-mock';
import { catalogue, client, integration } from './fixtures';
import { formatDateTime } from './module-mocks';
import { en, renderWithProviders } from './testkit';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('./hooks-mock')).hooks,
}));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));
vi.mock('@duncit/app-settings', async (importOriginal) => {
  const { formatDateTime: format } = await import('./module-mocks');
  return { ...(await importOriginal<typeof import('@duncit/app-settings')>()), useDateFormat: () => ({ formatDateTime: format }) };
});

const ns = 'onboardingIntegrations.integrations';
const PARTNER = client({ last_failure_at: '2026-12-07T10:00:00.000Z', last_error: 'Rate limit hit' });

const mount = (rows: Integration[] = [integration(), PARTNER]) => {
  answerQuery(ONBOARDING_INTEGRATIONS, { data: { onboardingIntegrations: rows } });
  answerQuery(ONBOARDING_API_CATALOGUE, { data: { onboardingApiCatalogue: catalogue() } });
  renderWithProviders(<IntegrationsPanel />);
};

const confirmDialog = () => screen.findByRole('dialog');

beforeEach(() => {
  resetApollo();
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
  Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => undefined) } });
});

describe('IntegrationsPanel — reading', () => {
  it('lists built-ins apart from partner clients, with scopes, rate, key prefix and last activity', () => {
    mount();
    const builtIn = screen.getByRole('region', { name: en(`${ns}.builtIn`) });
    const clients = screen.getByRole('region', { name: en(`${ns}.clients`) });
    expect(within(builtIn).getByTestId('integration-WEBSITE')).toBeInTheDocument();
    expect(within(builtIn).queryByTestId('rotate-WEBSITE')).toBeNull();

    const card = within(clients).getByTestId(`integration-${PARTNER.key}`);
    expect(card).toHaveTextContent(en('onboardingIntegrations.scopes.config_read'));
    expect(card).toHaveTextContent(en(`${ns}.rateLimit`, { count: 60 }));
    expect(card).toHaveTextContent(en(`${ns}.keyPrefix`, { prefix: 'dk_live_ab' }));
    expect(card).toHaveTextContent(en(`${ns}.lastSuccess`, { when: formatDateTime('2026-12-07T09:00:00.000Z') }));
    expect(card).toHaveTextContent(en(`${ns}.lastFailure`, { when: formatDateTime('2026-12-07T10:00:00.000Z') }));
    expect(card).toHaveTextContent('Rate limit hit');
  });

  it('says when there is no partner client, and when a client has no live key or activity', () => {
    mount([integration({ last_success_at: null })]);
    expect(screen.getByText(en(`${ns}.noClients`))).toBeInTheDocument();
    expect(screen.getByTestId('integration-WEBSITE')).toHaveTextContent(en(`${ns}.lastSuccess`, { when: en('onboardingIntegrations.never') }));
  });

  it('shows a revoked client as having no key', () => {
    mount([client({ key_prefix: null, enabled: false })]);
    expect(screen.getByText(new RegExp(en(`${ns}.noKey`)))).toBeInTheDocument();
    expect(screen.getByTestId('toggle-API_1a2b3c4d')).not.toBeChecked();
  });
});

describe('IntegrationsPanel — changing', () => {
  it('switches a channel off and refetches the list', async () => {
    mount();
    fireEvent.click(screen.getByRole('switch', { name: en(`${ns}.enableAria`, { name: 'Website' }) }));
    await waitFor(() => expect(mutationOf(UPDATE_ONBOARDING_INTEGRATION)).toHaveBeenCalledWith({ variables: { key: 'WEBSITE', input: { enabled: false } } }));
    expect(notifySuccess).toHaveBeenCalledWith(en('onboardingIntegrations.saved'));
    expect(mutationOptions.get(UPDATE_ONBOARDING_INTEGRATION)).toEqual({ refetchQueries: [{ query: ONBOARDING_INTEGRATIONS }] });
  });

  it('says why a switch failed', async () => {
    mutationOf(UPDATE_ONBOARDING_INTEGRATION).mockRejectedValueOnce(new Error('Access Denied')).mockRejectedValueOnce({});
    mount();
    fireEvent.click(screen.getByTestId('toggle-WEBSITE'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Access Denied'));
    fireEvent.click(screen.getByTestId('toggle-WEBSITE'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en('onboardingIntegrations.saveFailed')));
  });

  it('creates a client and shows its key once, copyable', async () => {
    mutationOf(CREATE_ONBOARDING_API_CLIENT).mockResolvedValue({ data: { createOnboardingApiClient: { raw_key: 'dk_live_secretvalue', integration: PARTNER } } });
    mount();
    fireEvent.click(screen.getByTestId('add-api-client'));
    fireEvent.change(screen.getByTestId('api-client-name'), { target: { value: 'Partner CRM' } });
    fireEvent.click(screen.getByTestId('api-client-scope-onboarding:meeting:write'));
    fireEvent.click(screen.getByTestId('api-client-submit'));

    expect(await screen.findByTestId('oi-revealed-value')).toHaveTextContent('dk_live_secretvalue');
    expect(mutationOf(CREATE_ONBOARDING_API_CLIENT)).toHaveBeenCalledWith({ variables: { input: { name: 'Partner CRM', scopes: ['onboarding:meeting:write'], rate_limit_per_minute: 60 } } });
    expect(screen.getByText(en('onboardingIntegrations.keyReveal.keyWarning'))).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('oi-copy-value'));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('dk_live_secretvalue'));
    expect(await screen.findByText(en('onboardingIntegrations.copied'))).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('oi-reveal-done'));
    await waitFor(() => expect(screen.queryByTestId('oi-revealed-value')).toBeNull());
  });

  it('keeps the form open and says why when creating fails', async () => {
    mutationOf(CREATE_ONBOARDING_API_CLIENT).mockRejectedValue(new Error('Unknown scope: x'));
    mount();
    fireEvent.click(screen.getByTestId('add-api-client'));
    fireEvent.change(screen.getByTestId('api-client-name'), { target: { value: 'Partner CRM' } });
    fireEvent.click(screen.getByTestId('api-client-scope-onboarding:config:read'));
    fireEvent.click(screen.getByTestId('api-client-submit'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Unknown scope: x'));
    expect(screen.getByTestId('api-client-form')).toBeInTheDocument();
    fireEvent.click(screen.getByText(en('onboardingIntegrations.cancel')));
    await waitFor(() => expect(screen.queryByTestId('api-client-form')).toBeNull());
  });

  it('rotates a key only after the confirm, and shows the new key once', async () => {
    mutationOf(ROTATE_ONBOARDING_API_KEY).mockResolvedValue({ data: { rotateOnboardingApiKey: { raw_key: 'dk_live_rotated', integration: PARTNER } } });
    mount();
    fireEvent.click(screen.getByTestId(`rotate-${PARTNER.key}`));
    const dialog = await confirmDialog();
    expect(dialog).toHaveTextContent(en(`${ns}.rotateBody`));
    fireEvent.click(within(dialog).getByRole('button', { name: en(`${ns}.rotate`) }));
    expect(await screen.findByTestId('oi-revealed-value')).toHaveTextContent('dk_live_rotated');
    expect(mutationOf(ROTATE_ONBOARDING_API_KEY)).toHaveBeenCalledWith({ variables: { key: PARTNER.key } });
  });

  it('does nothing when the rotate or revoke confirm is cancelled', async () => {
    mount();
    fireEvent.click(screen.getByTestId(`rotate-${PARTNER.key}`));
    fireEvent.click(within(await confirmDialog()).getByRole('button', { name: /cancel/i }));
    fireEvent.click(screen.getByTestId(`revoke-${PARTNER.key}`));
    fireEvent.click(within(await confirmDialog()).getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mutationOf(ROTATE_ONBOARDING_API_KEY)).not.toHaveBeenCalled();
    expect(mutationOf(REVOKE_ONBOARDING_API_CLIENT)).not.toHaveBeenCalled();
  });

  it('revokes a client after the confirm', async () => {
    mount();
    fireEvent.click(screen.getByTestId(`revoke-${PARTNER.key}`));
    fireEvent.click(within(await confirmDialog()).getByRole('button', { name: en(`${ns}.revoke`) }));
    await waitFor(() => expect(mutationOf(REVOKE_ONBOARDING_API_CLIENT)).toHaveBeenCalledWith({ variables: { key: PARTNER.key } }));
    expect(notifySuccess).toHaveBeenCalled();
  });

  it('says so when the clipboard refuses, so the key can be copied by hand', async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => Promise.reject(new Error('denied'))) } });
    mutationOf(ROTATE_ONBOARDING_API_KEY).mockResolvedValue({ data: { rotateOnboardingApiKey: { raw_key: 'dk_live_rotated', integration: PARTNER } } });
    mount();
    fireEvent.click(screen.getByTestId(`rotate-${PARTNER.key}`));
    fireEvent.click(within(await confirmDialog()).getByRole('button', { name: en(`${ns}.rotate`) }));
    fireEvent.click(await screen.findByTestId('oi-copy-value'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en('onboardingIntegrations.copyFailed')));
  });

  it('opens no key dialog when the server sends no key back', async () => {
    mutationOf(ROTATE_ONBOARDING_API_KEY).mockResolvedValue({ data: undefined });
    mutationOf(CREATE_ONBOARDING_API_CLIENT).mockResolvedValue({ data: undefined });
    mount();
    fireEvent.click(screen.getByTestId(`rotate-${PARTNER.key}`));
    fireEvent.click(within(await confirmDialog()).getByRole('button', { name: en(`${ns}.rotate`) }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalled());
    expect(screen.queryByTestId('oi-revealed-value')).toBeNull();

    fireEvent.click(screen.getByTestId('add-api-client'));
    fireEvent.change(screen.getByTestId('api-client-name'), { target: { value: 'Partner CRM' } });
    fireEvent.click(screen.getByTestId('api-client-scope-onboarding:config:read'));
    fireEvent.click(screen.getByTestId('api-client-submit'));
    await waitFor(() => expect(screen.queryByTestId('api-client-form')).toBeNull());
    expect(screen.queryByTestId('oi-revealed-value')).toBeNull();
  });

  it('offers no scope to tick while the catalogue is still loading, and Escape closes the form', async () => {
    answerQuery(ONBOARDING_INTEGRATIONS, { data: { onboardingIntegrations: [] } });
    renderWithProviders(<IntegrationsPanel />);
    // No built-in channel yet: the section stays empty without a notice.
    expect(within(screen.getByRole('region', { name: en(`${ns}.builtIn`) })).queryByText(en(`${ns}.noClients`))).toBeNull();
    fireEvent.click(screen.getByTestId('add-api-client'));
    expect(within(screen.getByTestId('api-client-form')).queryAllByRole('checkbox')).toHaveLength(0);
    fireEvent.keyDown(screen.getByTestId('api-client-form'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('api-client-form')).toBeNull());
  });

  it('draws no list while loading', () => {
    answerQuery(ONBOARDING_INTEGRATIONS, { loading: true });
    renderWithProviders(<IntegrationsPanel />);
    expect(screen.queryByTestId('add-api-client')).toBeNull();
  });
});
