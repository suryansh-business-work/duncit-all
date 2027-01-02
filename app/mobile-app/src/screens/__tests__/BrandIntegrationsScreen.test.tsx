import { Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { BrandIntegrationProvider } from '@/generated/graphql/graphql';
import {
  DeletePartnerIntegrationDocument,
  MyPartnerIntegrationsDocument,
  RecheckPartnerIntegrationDocument,
  SavePartnerIntegrationDocument,
} from '@/graphql/brand-integrations';
import { BrandIntegrationsScreen } from '@/screens/BrandIntegrationsScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: jest.fn(), goBack: jest.fn() }),
}));
const mockRequest = graphqlRequest as jest.Mock;

const status = (over: Record<string, unknown> = {}) => ({
  provider: BrandIntegrationProvider.Razorpay,
  configured: true,
  connected: true,
  checked_at: '2026-11-01T10:00:00.000Z',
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
const RAZORPAY = {
  id: 'c1',
  provider: BrandIntegrationProvider.Razorpay,
  label: 'Main Razorpay',
  status: status(),
  brands: [{ id: 'b1', brand_name: 'Paws' }],
};
const SHIPROCKET = {
  id: 'c2',
  provider: BrandIntegrationProvider.Shiprocket,
  label: 'Warehouse SR',
  status: status({
    provider: BrandIntegrationProvider.Shiprocket,
    connected: false,
    identifier: 'ops@paws.in',
    live_mode: false,
    message: 'ShipRocket refused the login',
    details: ['Check the API user password'],
    sandbox: true,
    sandbox_identifier: 'sandbox@paws.in',
    has_sandbox_secret: true,
  }),
  brands: [],
};

/** Answers each operation; anything not listed fails loudly. */
function serve(handlers: Map<unknown, (vars: Record<string, unknown>) => unknown>) {
  mockRequest.mockImplementation((doc: unknown, vars: Record<string, unknown>) => {
    const handler = handlers.get(doc);
    return handler
      ? Promise.resolve().then(() => handler(vars))
      : Promise.reject(new Error('unexpected operation'));
  });
}
const listing = (connections: unknown[]) =>
  new Map<unknown, (vars: Record<string, unknown>) => unknown>([
    [MyPartnerIntegrationsDocument, () => ({ myPartnerIntegrations: connections })],
  ]);

/** Opens a saved account's menu and picks one of its actions. */
async function pick(id: string, action: 'edit' | 'recheck' | 'delete') {
  fireEvent.press(await screen.findByTestId(`connection-row-${id}-menu`));
  fireEvent.press(screen.getByTestId(`connection-row-${id}-action-${action}`));
}

beforeEach(() => {
  mockRequest.mockReset();
  jest.mocked(Clipboard.setStringAsync).mockReset();
});

describe('BrandIntegrationsScreen', () => {
  it('lists each provider with its saved accounts, status and the brands using them', async () => {
    serve(listing([RAZORPAY, SHIPROCKET]));
    renderWithProviders(<BrandIntegrationsScreen />);
    expect(await screen.findByTestId('connection-row-c1')).toHaveTextContent(/Main Razorpay/);
    const razorpay = screen.getByTestId('connection-row-c1');
    expect(razorpay).toHaveTextContent(/rzp_live_123/);
    expect(screen.getByTestId('connection-row-c1-brands')).toHaveTextContent(/Paws/);
    expect(screen.getByTestId('connection-row-c2')).toHaveTextContent(
      /ShipRocket refused the login/,
    );
    expect(screen.getByTestId('connection-row-c2')).toHaveTextContent(
      /Check the API user password/,
    );
    expect(screen.getAllByTestId('integration-chip-sandbox')).toHaveLength(1);
    expect(screen.getAllByTestId('integration-chip-mode')).toHaveLength(1);
    // In use: Delete is off in the menu, and the menu says why.
    fireEvent.press(screen.getByTestId('connection-row-c1-menu'));
    expect(screen.getByTestId('connection-row-c1-action-delete')).toBeDisabled();
    expect(screen.getByTestId('connection-row-c1-actions-hint')).toHaveTextContent(/in use/i);
    fireEvent.press(screen.getByTestId('connection-row-c1-actions-sheet-close'));
    fireEvent.press(screen.getByTestId('connection-row-c2-menu'));
    expect(screen.getByTestId('connection-row-c2-action-delete')).not.toBeDisabled();
    expect(screen.queryByTestId('connection-row-c2-actions-hint')).toBeNull();
  });

  it('says when a provider has no saved account, and shows a not-set-up one plainly', async () => {
    const unconfigured = { ...RAZORPAY, status: status({ configured: false }), brands: [] };
    serve(listing([unconfigured]));
    renderWithProviders(<BrandIntegrationsScreen />);
    expect(await screen.findByTestId('integrations-shiprocket-empty')).toBeTruthy();
    expect(screen.getByTestId('integration-chip-state')).toHaveTextContent(
      /Not set up|Not configured/i,
    );
  });

  it('marks a Razorpay test key, and leaves an unused account in place when the delete is cancelled', async () => {
    const testKey = {
      ...RAZORPAY,
      status: status({ live_mode: false, checked_at: null }),
      brands: [],
    };
    serve(listing([testKey]));
    renderWithProviders(<BrandIntegrationsScreen />);
    expect(await screen.findByTestId('integration-chip-mode')).toHaveTextContent(/Test/i);
    expect(screen.getByTestId('connection-row-c1')).not.toHaveTextContent(/Checked/i);
    await pick('c1', 'delete');
    fireEvent.press(screen.getByTestId('connection-row-c1-confirm-cancel'));
    await waitFor(() => expect(screen.queryByTestId('connection-row-c1-confirm')).toBeNull());
    expect(screen.getByTestId('connection-row-c1')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalledWith(
      DeletePartnerIntegrationDocument,
      expect.anything(),
      expect.anything(),
    );
  });

  it('fails with a Retry that loads again', async () => {
    mockRequest.mockRejectedValueOnce(new Error('Server unreachable'));
    renderWithProviders(<BrandIntegrationsScreen />);
    expect(await screen.findByTestId('brand-integrations-error')).toHaveTextContent(
      /Server unreachable/,
    );
    serve(listing([RAZORPAY]));
    fireEvent.press(screen.getByTestId('brand-integrations-retry'));
    expect(await screen.findByTestId('connection-row-c1')).toBeTruthy();
  });

  it('adds a Razorpay account with the shared rules, sending the provider enum and the typed key', async () => {
    const handlers = listing([]);
    const saved = { ...RAZORPAY, id: 'c9', label: 'New key', brands: [] };
    handlers.set(SavePartnerIntegrationDocument, () => ({ savePartnerIntegration: saved }));
    serve(handlers);
    renderWithProviders(<BrandIntegrationsScreen />);
    fireEvent.press(await screen.findByTestId('integrations-add-razorpay'));
    fireEvent.press(screen.getByTestId('connection-razorpay-save'));
    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
    expect(mockRequest).not.toHaveBeenCalledWith(
      SavePartnerIntegrationDocument,
      expect.anything(),
      expect.anything(),
    );

    fireEvent.changeText(screen.getByTestId('field-label'), '  New key ');
    fireEvent.changeText(screen.getByTestId('field-key_id'), 'rzp_test_1');
    fireEvent.changeText(screen.getByTestId('field-key_secret'), 'secret-value');
    fireEvent.press(screen.getByTestId('connection-razorpay-save'));
    expect(await screen.findByTestId('connection-row-c9')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(
      SavePartnerIntegrationDocument,
      {
        id: null,
        provider: BrandIntegrationProvider.Razorpay,
        input: {
          label: 'New key',
          razorpay: { key_id: 'rzp_test_1', key_secret: 'secret-value', webhook_secret: undefined },
        },
      },
      { auth: true },
    );
    expect(screen.getByTestId('brand-integrations-notice')).toHaveTextContent(/saved/i);
    expect(screen.queryByTestId('connection-form-razorpay')).toBeNull();
  });

  it('keeps a refused save in the sheet, and never pre-fills a saved secret', async () => {
    const handlers = listing([SHIPROCKET]);
    handlers.set(SavePartnerIntegrationDocument, () => {
      throw new Error('Label already used');
    });
    serve(handlers);
    renderWithProviders(<BrandIntegrationsScreen />);
    await pick('c2', 'edit');
    expect(screen.getByTestId('field-label').props.value).toBe('Warehouse SR');
    expect(screen.getByTestId('field-sandbox_email').props.value).toBe('sandbox@paws.in');
    expect(screen.getByTestId('field-sandbox_password').props.value).toBe('');
    // The production user is kept but not in use while sandbox mode is on.
    expect(screen.getByTestId('field-email').props.editable).toBe(false);
    expect(screen.getByTestId('integration-shiprocket-sandbox-warning')).toBeTruthy();
    fireEvent.press(screen.getByTestId('connection-shiprocket-save'));
    expect(await screen.findByTestId('connection-shiprocket-error')).toHaveTextContent(
      'Label already used',
    );
    expect(mockRequest).toHaveBeenCalledWith(
      SavePartnerIntegrationDocument,
      expect.objectContaining({ id: 'c2', provider: BrandIntegrationProvider.Shiprocket }),
      { auth: true },
    );
  });

  it('switches the ShipRocket sandbox off to use the production user again', async () => {
    serve(listing([SHIPROCKET]));
    renderWithProviders(<BrandIntegrationsScreen />);
    await pick('c2', 'edit');
    fireEvent(screen.getByTestId('integration-shiprocket-sandbox'), 'valueChange', false);
    await waitFor(() =>
      expect(screen.queryByTestId('integration-shiprocket-sandbox-section')).toBeNull(),
    );
    expect(screen.getByTestId('field-email').props.editable).toBe(true);
    fireEvent.press(screen.getByTestId('connection-shiprocket-cancel'));
    await waitFor(() => expect(screen.queryByTestId('connection-form-shiprocket')).toBeNull());
  });

  it('guides the connection: steps, vendor pages and the webhook URL to copy', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    jest
      .mocked(Clipboard.setStringAsync)
      .mockResolvedValueOnce(true)
      .mockRejectedValueOnce(new Error('Clipboard blocked'));
    serve(listing([]));
    renderWithProviders(<BrandIntegrationsScreen />);
    fireEvent.press(await screen.findByTestId('integrations-add-shiprocket'));
    expect(screen.getByTestId('integration-guide-shiprocket-webhook')).toHaveTextContent(
      /\/webhooks\/courier-updates$/,
    );
    fireEvent.press(screen.getByTestId('integration-guide-shiprocket-openApi'));
    expect(open).toHaveBeenCalledWith(expect.stringContaining('shiprocket.in'));
    fireEvent.press(screen.getByTestId('integration-guide-shiprocket-copy'));
    expect(await screen.findByText(/copied/i)).toBeTruthy();
    fireEvent.press(screen.getByTestId('integration-guide-shiprocket-copy'));
    expect(await screen.findByText('Clipboard blocked')).toBeTruthy();
    fireEvent.press(screen.getByTestId('integration-shiprocket-sandbox-open'));
    expect(open).toHaveBeenCalledWith(expect.stringContaining('sandbox'));
    fireEvent.press(screen.getByTestId('integration-guide-shiprocket-toggle'));
    expect(screen.queryByTestId('integration-guide-shiprocket-body')).toBeNull();
    open.mockRestore();
  });

  it('re-checks an account and deletes an unused one after confirming', async () => {
    const handlers = listing([RAZORPAY, SHIPROCKET]);
    const rechecked = {
      ...SHIPROCKET,
      status: { ...SHIPROCKET.status, connected: true, message: '' },
    };
    handlers.set(RecheckPartnerIntegrationDocument, () => ({
      recheckPartnerIntegration: rechecked,
    }));
    handlers.set(DeletePartnerIntegrationDocument, () => ({ deletePartnerIntegration: true }));
    serve(handlers);
    renderWithProviders(<BrandIntegrationsScreen />);
    await pick('c2', 'recheck');
    await waitFor(() =>
      expect(screen.getByTestId('connection-row-c2')).not.toHaveTextContent(/refused/),
    );
    await pick('c2', 'delete');
    fireEvent.press(screen.getByTestId('connection-row-c2-confirm-confirm'));
    await waitFor(() =>
      expect(mockRequest).toHaveBeenCalledWith(
        DeletePartnerIntegrationDocument,
        { id: 'c2' },
        { auth: true },
      ),
    );
    await waitFor(() => expect(screen.queryByTestId('connection-row-c2')).toBeNull());
    expect(mockRequest).toHaveBeenCalledWith(
      DeletePartnerIntegrationDocument,
      { id: 'c2' },
      { auth: true },
    );
    expect(screen.getByTestId('brand-integrations-notice')).toHaveTextContent(/deleted/i);
  });

  it('says why a re-check failed', async () => {
    const handlers = listing([SHIPROCKET]);
    handlers.set(RecheckPartnerIntegrationDocument, () => {
      throw new Error('Vendor timed out');
    });
    serve(handlers);
    renderWithProviders(<BrandIntegrationsScreen />);
    await pick('c2', 'recheck');
    expect(await screen.findByTestId('brand-integrations-notice')).toHaveTextContent(
      'Vendor timed out',
    );
  });
});
