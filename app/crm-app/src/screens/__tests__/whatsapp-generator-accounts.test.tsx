import { act, configure, fireEvent, screen, waitFor } from '@testing-library/react-native';

import type { WaAccount } from '@/features/wa/types';
import { useWaExtraction } from '@/features/whatsapp-generator/extractionStore';
import { CrmAppUserLeadStatsDocument } from '@/graphql/userLeads';
import * as docs from '@/graphql/whatsappGenerator';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { renderWithTheme, waAccount } from '@/test-utils';
import { logs } from '@duncit/logs';
import { WhatsAppGeneratorScreen } from '../whatsapp-generator/WhatsAppGeneratorScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/services/haptics', () => ({
  haptics: { tap: jest.fn(), success: jest.fn(), error: jest.fn() },
}));
const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: {} }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

/** The linked accounts: connect another, disconnect, reconnect, and log one out. */

// The whole screen draws at once here; a busy machine needs more than the default second.
configure({ asyncUtilTimeout: 4000 });

const request = gqlRequest as jest.Mock;
const SALES = waAccount();
const PUNE = waAccount({ id: 'acc2', phone: '919800000002', name: 'Duncit Pune' });
const FRESH = waAccount({
  id: 'acc9',
  status: 'CONNECTING',
  phone: null,
  name: null,
  is_linked: false,
  connected_at: null,
});
let accounts: WaAccount[];
type Vars = Record<string, unknown>;
type Handler = (vars: Vars) => unknown;
let answers: Map<unknown, Handler>;
const patch = (id: unknown, o: Partial<WaAccount>) => {
  accounts = accounts.map((account) => (account.id === id ? { ...account, ...o } : account));
};
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const varsOf = (doc: unknown) => callsTo(doc).map(([, vars]) => vars);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const open = async () => {
  renderWithTheme(<WhatsAppGeneratorScreen />);
  await screen.findByTestId('wa-account-default');
};

beforeEach(() => {
  jest.clearAllMocks();
  accounts = [SALES, PUNE];
  answers = new Map<unknown, Handler>([
    [docs.CrmAppWhatsappAccountsDocument, () => ({ waAccounts: accounts })],
    [docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: 'data:image/png;base64,UVI=' } })],
    [docs.CrmAppWhatsappExtractionDocument, () => ({ waExtraction: null })],
    [
      docs.CrmAppWhatsappEnginesDocument,
      () => ({
        waEngines: [
          { id: 'whatsapp-web.js', available: true },
          { id: 'baileys', available: false },
        ],
      }),
    ],
    [
      docs.CrmAppWhatsappConnectDocument,
      ({ account_id }) => {
        patch(account_id, { status: 'CONNECTING', last_error: null });
        return { waConnect: { id: account_id } };
      },
    ],
    [
      docs.CrmAppWhatsappDisconnectDocument,
      ({ account_id }) => {
        patch(account_id, { status: 'DISCONNECTED', connected_at: null });
        return { waDisconnect: { id: account_id } };
      },
    ],
    [
      docs.CrmAppWhatsappLogoutDocument,
      ({ account_id }) => {
        accounts = accounts.filter((account) => account.id !== account_id);
        return { waLogout: { id: account_id } };
      },
    ],
    [
      docs.CrmAppWhatsappAddAccountDocument,
      () => {
        accounts = [...accounts, FRESH];
        return { waAddAccount: { id: FRESH.id } };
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

describe('WhatsApp accounts — connect another', () => {
  it('starts linking one more, with its QR at once and a way to stop', async () => {
    await open();
    await press('wa-account-add');
    expect(callsTo(docs.CrmAppWhatsappAddAccountDocument)).toHaveLength(1);
    expect(await screen.findByTestId('wa-qr')).toBeOnTheScreen();
    expect(varsOf(docs.CrmAppWhatsappQrDocument)).toEqual([{ account_id: 'acc9' }]);
    expect(screen.getByTestId('wa-cancel-linking')).toBeOnTheScreen();
    expect(screen.getByText('2 accounts connected')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-account-add')).toBeNull();
    // Already started by the server: nothing else is asked to connect.
    expect(callsTo(docs.CrmAppWhatsappConnectDocument)).toHaveLength(0);
  });

  it('is busy meanwhile, and every other action waits', async () => {
    answers.set(docs.CrmAppWhatsappAddAccountDocument, () => new Promise(() => undefined));
    await open();
    await press('wa-account-add');
    expect(screen.getByTestId('wa-account-add-spinner')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-account-default-disconnect')).toBeDisabled();
    expect(screen.getByTestId('wa-account-acc2-logout')).toBeDisabled();
    expect(screen.getByTestId('wa-account-add')).toBeDisabled();
  });

  it('offers an account for groups only when this stack runs the Baileys engine, and links it there', async () => {
    answers.set(docs.CrmAppWhatsappEnginesDocument, () => ({
      waEngines: [
        { id: 'whatsapp-web.js', available: true },
        { id: 'baileys', available: true },
      ],
    }));
    await open();
    expect(
      await screen.findByText(
        'WhatsApp Web can no longer create groups. This links a number on the Baileys engine, which can. The same number can be linked on both.',
      ),
    ).toBeOnTheScreen();
    await press('wa-account-add-groups');
    expect(varsOf(docs.CrmAppWhatsappAddAccountDocument)).toEqual([{ engine: 'baileys' }]);
    expect(await screen.findByTestId('wa-qr')).toBeOnTheScreen();
  });

  it('adds a plain account on the default engine, and offers no groups account without Baileys', async () => {
    await open();
    await screen.findByTestId('wa-account-add');
    expect(screen.queryByTestId('wa-account-add-groups')).toBeNull();
    await press('wa-account-add');
    expect(varsOf(docs.CrmAppWhatsappAddAccountDocument)).toEqual([{}]);
  });

  it('still adds accounts when the engines cannot be read', async () => {
    const warn = jest.spyOn(logs.crmApp, 'warn').mockImplementation(() => undefined);
    answers.set(docs.CrmAppWhatsappEnginesDocument, () => {
      throw new Error('The engines could not be read.');
    });
    await open();
    expect(await screen.findByTestId('wa-account-add')).toBeEnabled();
    expect(screen.queryByTestId('wa-account-add-groups')).toBeNull();
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith('crm-app/WhatsAppAccounts', 'engines', expect.anything()),
    );
  });

  it('marks an account linked on the groups engine', async () => {
    accounts = [SALES, waAccount({ id: 'b1', phone: '919800000009', engine: 'baileys' })];
    await open();
    expect(await screen.findByTestId('wa-account-b1-engine')).toHaveTextContent('Groups (Baileys)');
    expect(screen.queryByTestId('wa-account-default-engine')).toBeNull();
  });

  it('says why no more can be linked', async () => {
    answers.set(docs.CrmAppWhatsappAddAccountDocument, () => {
      throw new Error('Up to 5 accounts can be linked.');
    });
    await open();
    await press('wa-account-add');
    expect(await screen.findByTestId('wa-accounts-error')).toHaveTextContent(
      /Up to 5 accounts can be linked\./,
    );
    expect(haptics.error).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('wa-account-add')).toBeEnabled();
  });
});

describe('WhatsApp accounts — disconnect and reconnect', () => {
  it('disconnects one account and leaves the other connected', async () => {
    await open();
    expect(screen.getByTestId('wa-account-acc2-disconnect')).toHaveProp(
      'aria-label',
      'Disconnect Duncit Pune (+919800000002)',
    );
    await press('wa-account-acc2-disconnect');
    expect(varsOf(docs.CrmAppWhatsappDisconnectDocument)).toEqual([{ account_id: 'acc2' }]);
    expect(await screen.findByTestId('wa-account-acc2-reconnect')).toHaveProp(
      'aria-label',
      'Reconnect Duncit Pune (+919800000002)',
    );
    expect(screen.getByText('1 account connected')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-account-default-disconnect')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppWhatsappConnectDocument)).toHaveLength(0);
  });

  it('offers to start again what a person disconnected, rather than starting it', async () => {
    accounts = [SALES];
    await open();
    await press('wa-account-default-disconnect');
    expect(
      await screen.findByText('Linking is off. Start it to get a new QR code.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Log out Duncit Sales (+919812345678)')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppWhatsappConnectDocument)).toHaveLength(0);
    expect(screen.queryByTestId('wa-tab-users')).toBeNull();
    await press('wa-connect');
    expect(varsOf(docs.CrmAppWhatsappConnectDocument)).toEqual([
      { restart: false, account_id: 'default' },
    ]);
  });

  it('shows why a disconnect was refused, with the account still connected', async () => {
    answers.set(docs.CrmAppWhatsappDisconnectDocument, () => {
      throw new Error('Gateway offline');
    });
    await open();
    await press('wa-account-default-disconnect');
    expect(await screen.findByTestId('wa-accounts-error')).toHaveTextContent(/Gateway offline/);
    expect(screen.getByTestId('wa-account-default-disconnect')).toBeEnabled();
    // The next action clears it.
    await press('wa-account-acc2-disconnect');
    expect(await screen.findByTestId('wa-accounts-error')).toHaveTextContent(/Gateway offline/);
    expect(varsOf(docs.CrmAppWhatsappDisconnectDocument)).toEqual([
      { account_id: 'default' },
      { account_id: 'acc2' },
    ]);
  });

  it('reconnects a stopped account, and restarts a failed one', async () => {
    accounts = [
      SALES,
      { ...PUNE, status: 'DISCONNECTED', connected_at: null },
      waAccount({
        id: 'acc3',
        status: 'ERROR',
        phone: '919800000003',
        name: null,
        connected_at: null,
        last_error: 'auth timeout',
      }),
    ];
    await open();
    expect(screen.getByTestId('wa-account-acc3')).toHaveTextContent(/auth timeout/);
    await press('wa-account-acc2-reconnect');
    expect(await screen.findByTestId('wa-account-acc2-status')).toHaveTextContent('Connecting');
    expect(screen.getByTestId('wa-account-acc2-reconnect')).toBeDisabled();
    await press('wa-account-acc3-reconnect');
    expect(varsOf(docs.CrmAppWhatsappConnectDocument)).toEqual([
      { restart: false, account_id: 'acc2' },
      { restart: true, account_id: 'acc3' },
    ]);
    expect(screen.queryByText('auth timeout')).toBeNull();
  });
});

describe('WhatsApp accounts — log out', () => {
  it('asks first, and changes nothing when it is cancelled', async () => {
    await open();
    await press('wa-account-acc2-logout');
    expect(await screen.findByText('Log out Duncit Pune (+919800000002)?')).toBeOnTheScreen();
    expect(screen.getByText(/its bulk sends pause/)).toBeOnTheScreen();
    await press('wa-logout-cancel');
    expect(screen.queryByTestId('wa-logout')).toBeNull();
    expect(callsTo(docs.CrmAppWhatsappLogoutDocument)).toHaveLength(0);
    expect(screen.getByTestId('wa-account-acc2')).toBeOnTheScreen();
  });

  it('logs one account out and says so, while another stays connected', async () => {
    await open();
    await press('wa-account-acc2-logout');
    await press('wa-logout-confirm');
    expect(varsOf(docs.CrmAppWhatsappLogoutDocument)).toEqual([{ account_id: 'acc2' }]);
    expect(await screen.findByTestId('wa-logged-out')).toHaveTextContent(
      /Duncit Pune \(\+919800000002\) is logged out/,
    );
    expect(haptics.success).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('wa-logout')).toBeNull();
    expect(screen.queryByTestId('wa-account-acc2')).toBeNull();
    expect(callsTo(docs.CrmAppWhatsappAddAccountDocument)).toHaveLength(0);
    // Asking about the next one takes the last answer away.
    await press('wa-account-default-logout');
    expect(screen.queryByTestId('wa-logged-out')).toBeNull();
  });

  it('opens the next QR when the only connected account is logged out', async () => {
    accounts = [SALES];
    answers.set(CrmAppUserLeadStatsDocument, () => ({
      waLeadStats: { total_leads: 0, total_communities: 0, total_groups: 0, total_contacts: 3 },
    }));
    await open();
    await press('wa-account-default-logout');
    await press('wa-logout-confirm');
    expect(callsTo(docs.CrmAppWhatsappAddAccountDocument)).toHaveLength(1);
    expect(await screen.findByTestId('wa-qr')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-logged-out')).toBeOnTheScreen();
    // What was extracted before is still there.
    expect(screen.getByTestId('wa-tab-users')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-cached')).toBeOnTheScreen();
  });

  it('still says who was logged out when there is nothing extracted to show', async () => {
    accounts = [SALES];
    await open();
    await press('wa-account-default-logout');
    await press('wa-logout-confirm');
    expect(await screen.findByTestId('wa-connect-hint')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-logged-out')).toHaveTextContent(/is logged out/);
  });

  it('logs out and connects another at once', async () => {
    await open();
    await press('wa-account-acc2-logout');
    expect(screen.getByText('Log out and connect another')).toBeOnTheScreen();
    await press('wa-logout-add');
    expect(varsOf(docs.CrmAppWhatsappLogoutDocument)).toEqual([{ account_id: 'acc2' }]);
    expect(callsTo(docs.CrmAppWhatsappAddAccountDocument)).toHaveLength(1);
    expect(await screen.findByTestId('wa-qr')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-account-default')).toBeOnTheScreen();
  });

  it('waits for the answer, then shows why it was refused and links nothing new', async () => {
    let refuse: (error: Error) => void = () => undefined;
    answers.set(
      docs.CrmAppWhatsappLogoutDocument,
      () =>
        new Promise((_, reject) => {
          refuse = reject;
        }),
    );
    await open();
    await press('wa-account-acc2-logout');
    await press('wa-logout-add');
    expect(screen.getByTestId('wa-logout-cancel')).toBeDisabled();
    expect(screen.getByTestId('wa-logout-add')).toBeDisabled();
    await act(async () => refuse(new Error('Gateway offline')));
    expect(await screen.findByTestId('wa-accounts-error')).toHaveTextContent(/Gateway offline/);
    expect(screen.queryByTestId('wa-logout')).toBeNull();
    expect(screen.queryByTestId('wa-logged-out')).toBeNull();
    expect(callsTo(docs.CrmAppWhatsappAddAccountDocument)).toHaveLength(0);
    expect(haptics.success).not.toHaveBeenCalled();
  });
});
