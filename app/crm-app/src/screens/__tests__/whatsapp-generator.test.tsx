import { act, configure, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { WaAccount } from '@/features/wa/types';
import { useWaExtraction } from '@/features/whatsapp-generator/extractionStore';
import { CrmAppUserLeadStatsDocument } from '@/graphql/userLeads';
import * as docs from '@/graphql/whatsappGenerator';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme, waAccount } from '@/test-utils';
import { WhatsAppGeneratorScreen } from '../whatsapp-generator/WhatsAppGeneratorScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: {} }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

/** CRM › Tools › WhatsApp Lead Generator as it opens: what it starts by itself, and what it shows. */

// The whole screen draws at once here; a busy machine needs more than the default second.
configure({ asyncUtilTimeout: 4000 });

const request = gqlRequest as jest.Mock;
const QR = 'data:image/png;base64,UVI=';
const NEW = waAccount({
  status: 'DISCONNECTED',
  phone: null,
  name: null,
  is_linked: false,
  connected_at: null,
});
let accounts: WaAccount[];
type Vars = Record<string, unknown>;
type Handler = (vars: Vars) => unknown;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const connects = () => callsTo(docs.CrmAppWhatsappConnectDocument).map(([, vars]) => vars);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const never = () => new Promise(() => undefined);

beforeEach(() => {
  jest.clearAllMocks();
  accounts = [NEW];
  answers = new Map<unknown, Handler>([
    [docs.CrmAppWhatsappAccountsDocument, () => ({ waAccounts: accounts })],
    [docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: QR } })],
    [docs.CrmAppWhatsappExtractionDocument, () => ({ waExtraction: null })],
    [
      docs.CrmAppWhatsappConnectDocument,
      ({ account_id }) => {
        accounts = accounts.map((account) =>
          account.id === account_id
            ? { ...account, status: 'CONNECTING', last_error: null }
            : account,
        );
        return { waConnect: { id: account_id } };
      },
    ],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Vars = {}) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
});

afterEach(() => {
  useWaExtraction.getState().stop();
});

describe('WhatsAppGeneratorScreen — nothing connected', () => {
  it('shows the QR to scan and the three steps without anything being pressed or typed', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    const qr = await screen.findByTestId('wa-qr');
    expect(qr.props.source).toEqual({ uri: QR });
    expect(qr.props.accessibilityLabel).toBe('WhatsApp QR');
    expect(connects()).toEqual([{ restart: false, account_id: 'default' }]);
    expect(callsTo(docs.CrmAppWhatsappQrDocument)[0]?.[1]).toEqual({ account_id: 'default' });
    expect(callsTo(docs.CrmAppWhatsappAccountsDocument)[0]?.[1]).toEqual({ refresh: true });
    expect(mockNav.setOptions).toHaveBeenCalledWith({ title: 'WhatsApp Lead Generator' });
    expect(screen.getByText('WhatsApp accounts')).toBeOnTheScreen();
    expect(screen.getByText('0 accounts connected')).toBeOnTheScreen();
    expect(screen.getByText('Connecting')).toBeOnTheScreen();
    expect(screen.getByText('Open WhatsApp on the phone you want to use.')).toBeOnTheScreen();
    expect(
      screen.getByText('Open Settings, or the three dots, and tap Linked devices.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Tap Link a device and scan this code.')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-connect-hint')).toBeOnTheScreen();
    // Nothing to give up, nothing to log out, and no second account before a first one.
    expect(screen.queryByTestId('wa-cancel-linking')).toBeNull();
    expect(screen.queryByTestId('wa-link-logout')).toBeNull();
    expect(screen.queryByTestId('wa-account-add')).toBeNull();
  });

  it('says the code is on its way until the gateway hands one over', async () => {
    answers.set(docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: null } }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(
      await screen.findByText('Getting the QR code. This can take up to two minutes.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-qr')).toBeNull();
    expect(screen.getByText(/It restarts by itself/)).toBeOnTheScreen();
    expect(screen.getByTestId('wa-link-with-number')).toBeDisabled();
  });

  it('says why the start was refused, and starts again when asked', async () => {
    let refuse = true;
    const connect = answers.get(docs.CrmAppWhatsappConnectDocument);
    answers.set(docs.CrmAppWhatsappConnectDocument, (vars) => {
      if (refuse) throw new Error('Gateway refused the session');
      return connect?.(vars);
    });
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByTestId('wa-link-error')).toHaveTextContent(
      /Gateway refused the session/,
    );
    expect(
      await screen.findByText('Linking is off. Start it to get a new QR code.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-link-steps')).toBeNull();
    refuse = false;
    expect(screen.getByText('Show the QR code')).toBeOnTheScreen();
    await press('wa-connect');
    expect(await screen.findByTestId('wa-qr')).toBeOnTheScreen();
    expect(connects()).toHaveLength(2);
    expect(connects()[1]).toEqual({ restart: false, account_id: 'default' });
    expect(screen.queryByTestId('wa-link-error')).toBeNull();
  });

  it('restarts a session whose engine failed, showing what the gateway said', async () => {
    accounts = [{ ...NEW, status: 'ERROR', last_error: 'Failed to launch the browser process' }];
    answers.set(docs.CrmAppWhatsappConnectDocument, never);
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByText('Failed to launch the browser process')).toBeOnTheScreen();
    expect(screen.getByText('Error')).toBeOnTheScreen();
    await waitFor(() => expect(connects()).toEqual([{ restart: true, account_id: 'default' }]));
  });

  it('says what to do when the gateway lost the reason, until the restart is under way', async () => {
    let answer: (value: unknown) => void = () => undefined;
    accounts = [{ ...NEW, status: 'ERROR' }];
    answers.set(
      docs.CrmAppWhatsappConnectDocument,
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(
      await screen.findByText(
        'WhatsApp stopped after an earlier error and is not running now. Press Restart connection, then scan the new QR.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('wa-connect')).toBeDisabled();
    accounts = [{ ...NEW, status: 'CONNECTING' }];
    await act(async () => answer({ waConnect: { id: 'default' } }));
    expect(await screen.findByTestId('wa-qr')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-link-error')).toBeNull();
    expect(screen.getByText('Restart connection')).toBeOnTheScreen();
  });

  it('connects a linked account that dropped on its own again, and can log it out instead', async () => {
    accounts = [waAccount({ status: 'DISCONNECTED' })];
    answers.set(docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: null } }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(
      await screen.findByText(
        'Connecting Duncit Sales (+919812345678). A QR code shows here if it has to be linked again.',
      ),
    ).toBeOnTheScreen();
    expect(connects()).toEqual([{ restart: false, account_id: 'default' }]);
    expect(await screen.findByText('Connecting')).toBeOnTheScreen();
    await press('wa-link-logout');
    expect(await screen.findByText('Log out Duncit Sales (+919812345678)?')).toBeOnTheScreen();
  });
});

describe('WhatsAppGeneratorScreen — accounts already there', () => {
  it('starts nothing that a person disconnected while another account is connected', async () => {
    accounts = [
      waAccount(),
      waAccount({
        id: 'acc2',
        status: 'DISCONNECTED',
        phone: '919800000002',
        name: null,
        connected_at: null,
      }),
    ];
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByText('Duncit Sales (+919812345678)')).toBeOnTheScreen();
    expect(screen.getByText('+919800000002')).toBeOnTheScreen();
    expect(screen.getByText('1 account connected')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-account-default-status')).toHaveTextContent('Connected');
    expect(screen.getByTestId('wa-account-acc2-status')).toHaveTextContent('Disconnected');
    expect(screen.getByTestId('wa-tab-communities')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-link-panel')).toBeNull();
    expect(connects()).toHaveLength(0);
  });

  it('reconnects every account that dropped on its own', async () => {
    accounts = [
      waAccount({ status: 'DISCONNECTED' }),
      waAccount({ id: 'acc2', status: 'ERROR', phone: '919800000002', last_error: 'auth timeout' }),
    ];
    answers.set(docs.CrmAppWhatsappConnectDocument, never);
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await waitFor(() =>
      expect(connects()).toEqual([
        { restart: false, account_id: 'default' },
        { restart: true, account_id: 'acc2' },
      ]),
    );
    // The first one is in the panel, the other one in the list with what went wrong.
    expect(screen.getByTestId('wa-link-panel')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-account-acc2')).toHaveTextContent(/auth timeout/);
  });

  it('names a linked account whose number and name the gateway did not give', async () => {
    accounts = [waAccount({ phone: null, name: null })];
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByText('WhatsApp account')).toBeOnTheScreen();
    expect(
      screen.getByText('Session saved. It stays linked when you leave this page.'),
    ).toBeOnTheScreen();
  });
});

describe('WhatsAppGeneratorScreen — loading', () => {
  it('shows why the accounts could not be read, and tries again', async () => {
    answers.set(docs.CrmAppWhatsappAccountsDocument, () => {
      throw new Error('Gateway offline');
    });
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByText('Gateway offline')).toBeOnTheScreen();
    expect(connects()).toHaveLength(0);
    answers.set(docs.CrmAppWhatsappAccountsDocument, () => ({ waAccounts: accounts }));
    await press('state-retry');
    expect(await screen.findByTestId('wa-qr')).toBeOnTheScreen();
  });

  it('reads the latest extraction job when it opens', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByTestId('wa-accounts');
    expect(callsTo(docs.CrmAppWhatsappExtractionDocument)).toHaveLength(1);
  });

  it('asks once, with the accounts, whether an earlier extraction left contacts to show', async () => {
    answers.set(CrmAppUserLeadStatsDocument, () => ({
      waLeadStats: { total_leads: 0, total_communities: 0, total_groups: 1, total_contacts: 2 },
    }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByTestId('wa-tab-users')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-link-panel')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-connect-hint')).toBeNull();
    expect(callsTo(CrmAppUserLeadStatsDocument)).toHaveLength(1);
  });
});
