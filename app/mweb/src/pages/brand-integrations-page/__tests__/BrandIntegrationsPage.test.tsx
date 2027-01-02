import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { STAY_PENDING } from '@duncit/brand-studio/test-link';
import BrandIntegrationsPage from '..';
import { renderBrandPage } from '../../brand-studio-shared/__tests__/renderBrandPage';

const status = (over: Record<string, unknown> = {}) => ({
  __typename: 'BrandIntegrationStatus',
  provider: 'RAZORPAY',
  configured: true,
  connected: true,
  checked_at: null,
  message: '',
  details: [],
  identifier: 'rzp_live_123',
  has_secret: true,
  pickup_location: '',
  live_mode: true,
  has_webhook_secret: false,
  sandbox: false,
  sandbox_identifier: null,
  has_sandbox_secret: false,
  sandbox_api_url: null,
  ...over,
});
const connection = (id: string, brands: string[] = []) => ({
  __typename: 'PartnerIntegration',
  id,
  provider: 'RAZORPAY',
  label: `Account ${id}`,
  status: status(),
  brands: brands.map((brand_name) => ({ __typename: 'PartnerIntegrationBrand', id: brand_name, brand_name })),
});

const renderIntegrations = (connections: unknown[], answers: Record<string, Record<string, unknown> | Error> = {}) =>
  renderBrandPage(<BrandIntegrationsPage />, {
    path: '/products/integrations',
    route: '/products/integrations',
    answers: { MwebMyPartnerIntegrations: { myPartnerIntegrations: connections }, ...answers },
  });

const openMenu = async (id: string) => fireEvent.click(await screen.findByTestId(`connection-row-${id}-menu`));

describe('BrandIntegrationsPage', () => {
  it('shows a provider with no account as an empty card, beside the saved ones', async () => {
    renderIntegrations([connection('c1', ['Paws'])]);
    expect(await screen.findByTestId('connection-row-c1-brands')).toHaveTextContent('Used by Paws');
    expect(screen.getByTestId('integrations-shiprocket-empty')).toHaveTextContent('No ShipRocket account saved yet.');
    expect(screen.queryByTestId('integrations-razorpay-empty')).toBeNull();
  });

  it('keeps Delete off, and says why, for an account a brand uses', async () => {
    renderIntegrations([connection('c1', ['Paws'])]);
    await openMenu('c1');
    expect(screen.getByTestId('connection-row-c1-action-delete')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('connection-row-c1-delete-hint')).toHaveTextContent('in use');
    fireEvent.click(screen.getByTestId('connection-row-c1-actions-sheet-close'));
    await waitFor(() => expect(screen.queryByTestId('connection-row-c1-actions-sheet')).toBeNull());
  });

  it('tests an account again, and deletes an unused one only after the confirm', async () => {
    const sent = renderIntegrations([connection('c2')], {
      MwebRecheckPartnerIntegration: { recheckPartnerIntegration: connection('c2') },
      MwebDeletePartnerIntegration: { deletePartnerIntegration: true },
    });
    await openMenu('c2');
    expect(screen.queryByTestId('connection-row-c2-delete-hint')).toBeNull();
    fireEvent.click(screen.getByTestId('connection-row-c2-action-recheck'));
    await waitFor(() => expect(sent.some((op) => op.name === 'MwebRecheckPartnerIntegration')).toBe(true));
    await waitFor(() => expect(screen.getByTestId('connection-row-c2-menu')).toBeEnabled());

    await openMenu('c2');
    fireEvent.click(screen.getByTestId('connection-row-c2-action-delete'));
    expect(sent.some((op) => op.name === 'MwebDeletePartnerIntegration')).toBe(false);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(sent.some((op) => op.name === 'MwebDeletePartnerIntegration')).toBe(true));
  });

  it('opens the saved account in the sheet to edit it, and Cancel closes it', async () => {
    renderIntegrations([connection('c2')]);
    await openMenu('c2');
    fireEvent.click(screen.getByTestId('connection-row-c2-action-edit'));
    expect(await screen.findByRole('textbox', { name: /Connection name/ })).toHaveValue('Account c2');
    fireEvent.click(screen.getByTestId('connection-razorpay-cancel'));
    await waitFor(() => expect(screen.queryByTestId('connection-form-razorpay')).toBeNull());
  });

  it('will not close the sheet while the save is with the server', async () => {
    const sent = renderIntegrations([connection('c2')], { MwebSavePartnerIntegration: STAY_PENDING });
    await openMenu('c2');
    fireEvent.click(screen.getByTestId('connection-row-c2-action-edit'));
    fireEvent.click(await screen.findByTestId('connection-razorpay-save'));
    await waitFor(() => expect(sent.some((op) => op.name === 'MwebSavePartnerIntegration')).toBe(true));
    fireEvent.click(screen.getByTestId('connection-dialog-close'));
    expect(screen.getByTestId('connection-form-razorpay')).toBeInTheDocument();
  });

  it('guides a new connection: the steps and links fold away', async () => {
    renderIntegrations([]);
    fireEvent.click(await screen.findByTestId('integrations-add-shiprocket'));
    const toggle = await screen.findByTestId('integration-guide-shiprocket-toggle');
    expect(toggle).toHaveTextContent('How to connect');
    expect(toggle).toHaveTextContent('Steps and links');
    expect(screen.getByTestId('integration-guide-shiprocket-openApi')).toHaveAttribute('target', '_blank');
    fireEvent.click(toggle);
    await waitFor(() => expect(screen.queryByTestId('integration-guide-shiprocket-body')).toBeNull());
  });
});
