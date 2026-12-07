/**
 * Settings › APIs & Integrations › API & Test: the server's catalogue drawn as
 * docs, and Test API run against a read endpoint.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import ApiCataloguePanel, { groupEndpoints } from '../src/api/ApiCataloguePanel';
import { ONBOARDING_API_CATALOGUE, TEST_ONBOARDING_API } from '../src/queries';
import { answerQuery, mutationOf, resetApollo } from './hooks-mock';
import { catalogue, endpoint } from './fixtures';
import { en, renderWithProviders } from './testkit';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('./hooks-mock')).hooks,
}));

beforeEach(() => resetApollo());

const open = (id: string) => fireEvent.click(within(screen.getByTestId(`endpoint-${id}`)).getByRole('button', { expanded: false }));

describe('groupEndpoints', () => {
  it('groups endpoints in the order the server lists them', () => {
    const groups = groupEndpoints([endpoint({ id: 'a', group: 'MEETING' }), endpoint({ id: 'b', group: 'CONFIG' }), endpoint({ id: 'c', group: 'MEETING' })]);
    expect(groups.map(([group, list]) => [group, list.map((row) => row.id)])).toEqual([
      ['MEETING', ['a', 'c']],
      ['CONFIG', ['b']],
    ]);
  });
});

describe('ApiCataloguePanel', () => {
  it('shows the base path, the key header and each endpoint under its group', () => {
    answerQuery(ONBOARDING_API_CATALOGUE, { data: { onboardingApiCatalogue: catalogue() } });
    renderWithProviders(<ApiCataloguePanel />);
    expect(screen.getByText('/api/onboarding/v1')).toBeInTheDocument();
    expect(screen.getByText(en('onboardingIntegrations.api.authHint', { header: 'x-api-key' }))).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Configuration' })).toContainElement(screen.getByTestId('endpoint-types'));
    expect(screen.getByRole('region', { name: 'Meetings' })).toContainElement(screen.getByTestId('endpoint-book'));
  });

  it('documents a write endpoint fully and says why it cannot be tested here', () => {
    answerQuery(ONBOARDING_API_CATALOGUE, { data: { onboardingApiCatalogue: catalogue() } });
    renderWithProviders(<ApiCataloguePanel />);
    open('book');
    const card = within(screen.getByTestId('endpoint-book'));
    expect(card.getByText(`${en('onboardingIntegrations.api.scope')}: ${en('onboardingIntegrations.scopes.meeting_write')}`)).toBeInTheDocument();
    expect(card.getByText(en('onboardingIntegrations.api.proofEmail'))).toBeInTheDocument();
    expect(card.getByRole('table', { name: en('onboardingIntegrations.api.params') })).toHaveTextContent(`slot_at (${en('onboardingIntegrations.api.required')})`);
    expect(card.getByLabelText(en('onboardingIntegrations.api.requestExample'))).toHaveTextContent('"slot_at": "2026-12-10T10:00:00Z"');
    expect(card.getByText(en('onboardingIntegrations.api.notTestable'))).toBeInTheDocument();
    expect(card.queryByTestId('api-test-form-book')).toBeNull();
  });

  it('tests a read endpoint and shows the masked answer with its timing and correlation ID', async () => {
    answerQuery(ONBOARDING_API_CATALOGUE, { data: { onboardingApiCatalogue: catalogue() } });
    mutationOf(TEST_ONBOARDING_API).mockResolvedValue({
      data: { testOnboardingApi: { endpoint_id: 'types', ok: true, duration_ms: 18, correlation_id: 'corr-9', response: '{"types":["HOST"]}', error: '' } },
    });
    renderWithProviders(<ApiCataloguePanel />);
    open('types');
    const card = within(screen.getByTestId('endpoint-types'));
    expect(card.getByText(en('onboardingIntegrations.api.noParams'))).toBeInTheDocument();
    expect(card.getByText(en('onboardingIntegrations.api.proofNone'))).toBeInTheDocument();
    fireEvent.click(card.getByTestId('api-test-run-types'));

    const result = await screen.findByTestId('api-test-result-types');
    expect(mutationOf(TEST_ONBOARDING_API)).toHaveBeenCalledWith({ variables: { endpoint_id: 'types', params: '{}' } });
    expect(result).toHaveTextContent(en('onboardingIntegrations.api.ok', { ms: 18 }));
    expect(result).toHaveTextContent(en('onboardingIntegrations.api.correlation', { id: 'corr-9' }));
    expect(result).toHaveTextContent('"HOST"');
  });

  it('sends no parameters when the box is emptied, and shows a failed answer with its error', async () => {
    answerQuery(ONBOARDING_API_CATALOGUE, { data: { onboardingApiCatalogue: catalogue() } });
    mutationOf(TEST_ONBOARDING_API).mockResolvedValue({
      data: { testOnboardingApi: { endpoint_id: 'types', ok: false, duration_ms: 5, correlation_id: 'corr-1', response: '', error: 'No slots' } },
    });
    renderWithProviders(<ApiCataloguePanel />);
    open('types');
    fireEvent.change(screen.getByTestId('api-test-params-types'), { target: { value: '  ' } });
    fireEvent.click(screen.getByTestId('api-test-run-types'));
    const result = await screen.findByTestId('api-test-result-types');
    expect(mutationOf(TEST_ONBOARDING_API)).toHaveBeenCalledWith({ variables: { endpoint_id: 'types', params: null } });
    expect(result).toHaveTextContent(`${en('onboardingIntegrations.api.failed', { ms: 5 })} · No slots`);
  });

  it('shows the server refusal when the test call itself fails, and clears an older answer', async () => {
    answerQuery(ONBOARDING_API_CATALOGUE, { data: { onboardingApiCatalogue: catalogue() } });
    mutationOf(TEST_ONBOARDING_API)
      .mockResolvedValueOnce({ data: { testOnboardingApi: { endpoint_id: 'types', ok: true, duration_ms: 1, correlation_id: 'c', response: '', error: '' } } })
      .mockRejectedValueOnce(new Error('Access Denied'))
      .mockRejectedValueOnce('boom');
    renderWithProviders(<ApiCataloguePanel />);
    open('types');
    fireEvent.click(screen.getByTestId('api-test-run-types'));
    await screen.findByTestId('api-test-result-types');
    fireEvent.click(screen.getByTestId('api-test-run-types'));
    expect(await screen.findByText('Access Denied')).toBeInTheDocument();
    expect(screen.queryByTestId('api-test-result-types')).toBeNull();
    fireEvent.click(screen.getByTestId('api-test-run-types'));
    expect(await screen.findByText(en('onboardingIntegrations.saveFailed'))).toBeInTheDocument();
  });

  it('keeps an unknown method neutral, marks only required parameters, and shows nothing when the test returns no data', async () => {
    const odd = endpoint({
      id: 'head',
      method: 'HEAD',
      params: [{ name: 'kind', in: 'query', type: 'string', required: false, description: 'HOST or VENUE' }],
    });
    answerQuery(ONBOARDING_API_CATALOGUE, { data: { onboardingApiCatalogue: catalogue({ endpoints: [odd] }) } });
    mutationOf(TEST_ONBOARDING_API).mockResolvedValue({ data: undefined });
    renderWithProviders(<ApiCataloguePanel />);
    open('head');
    const card = within(screen.getByTestId('endpoint-head'));
    expect(card.getByText('HEAD').closest('.MuiChip-root')).toHaveClass('MuiChip-colorDefault');
    expect(card.getByRole('cell', { name: 'kind' })).toBeInTheDocument();
    fireEvent.click(card.getByTestId('api-test-run-head'));
    await waitFor(() => expect(mutationOf(TEST_ONBOARDING_API)).toHaveBeenCalledWith({ variables: { endpoint_id: 'head', params: '{\n  "kind": ""\n}' } }));
    expect(screen.queryByTestId('api-test-result-head')).toBeNull();
  });

  it('draws no docs while loading, the error when the query fails, and a notice when nothing came back', async () => {
    answerQuery(ONBOARDING_API_CATALOGUE, { loading: true });
    const loading = renderWithProviders(<ApiCataloguePanel />);
    expect(screen.queryByTestId('endpoint-types')).toBeNull();
    expect(screen.queryByTestId('query-guard-error')).toBeNull();
    loading.unmount();

    answerQuery(ONBOARDING_API_CATALOGUE, { error: new Error('Network down') });
    const failed = renderWithProviders(<ApiCataloguePanel />);
    await waitFor(() => expect(screen.getByTestId('query-guard-error')).toHaveTextContent('Network down'));
    failed.unmount();

    answerQuery(ONBOARDING_API_CATALOGUE, { data: undefined });
    renderWithProviders(<ApiCataloguePanel />);
    expect(screen.getByTestId('query-guard-not-found')).toBeInTheDocument();
  });
});
