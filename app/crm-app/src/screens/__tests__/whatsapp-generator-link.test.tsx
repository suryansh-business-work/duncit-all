import { act, configure, fireEvent, screen } from '@testing-library/react-native';

import type { WaAccount } from '@/features/wa/types';
import { useWaExtraction } from '@/features/whatsapp-generator/extractionStore';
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

/** Linking one account: restart, giving it up, and a code to type instead of the QR. */

// The whole screen draws at once here; a busy machine needs more than the default second.
configure({ asyncUtilTimeout: 4000 });

const request = gqlRequest as jest.Mock;
const QR = 'data:image/png;base64,UVI=';
const LINKING = waAccount({
  id: 'acc2',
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
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const varsOf = (doc: unknown) => callsTo(doc).map(([, vars]) => vars);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const type = (text: string) => fireEvent.changeText(screen.getByTestId('wa-pairing-phone'), text);
const openCodeForm = async () => {
  renderWithTheme(<WhatsAppGeneratorScreen />);
  await screen.findByTestId('wa-qr');
  await press('wa-link-with-number');
};

beforeEach(() => {
  jest.clearAllMocks();
  accounts = [waAccount(), LINKING];
  answers = new Map<unknown, Handler>([
    [docs.CrmAppWhatsappAccountsDocument, () => ({ waAccounts: accounts })],
    [docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: QR } })],
    [docs.CrmAppWhatsappExtractionDocument, () => ({ waExtraction: null })],
    [
      docs.CrmAppWhatsappConnectDocument,
      ({ account_id }) => ({ waConnect: { id: String(account_id) } }),
    ],
    [
      docs.CrmAppWhatsappCancelLinkingDocument,
      ({ account_id }) => {
        accounts = accounts.filter((account) => account.id !== account_id);
        return { waCancelLinking: true };
      },
    ],
    [docs.CrmAppWhatsappPairingCodeDocument, () => ({ waPairingCode: 'ABCD-1234' })],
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

describe('WhatsApp Lead Generator — linking another account', () => {
  it('shows its own QR beside the connected one, and restarts only it', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByTestId('wa-qr')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-account-default')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-account-acc2')).toBeNull();
    expect(varsOf(docs.CrmAppWhatsappQrDocument)).toEqual([{ account_id: 'acc2' }]);
    // One is being linked already.
    expect(screen.queryByTestId('wa-account-add')).toBeNull();
    expect(varsOf(docs.CrmAppWhatsappConnectDocument)).toEqual([]);
    await press('wa-connect');
    expect(varsOf(docs.CrmAppWhatsappConnectDocument)).toEqual([
      { restart: true, account_id: 'acc2' },
    ]);
  });

  it('gives the linking up, and offers to connect another account again', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByTestId('wa-link-panel');
    await press('wa-cancel-linking');
    expect(varsOf(docs.CrmAppWhatsappCancelLinkingDocument)).toEqual([{ account_id: 'acc2' }]);
    expect(await screen.findByTestId('wa-account-add')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-link-panel')).toBeNull();
  });

  it('keeps linking, with the reason, when giving it up was refused', async () => {
    answers.set(docs.CrmAppWhatsappCancelLinkingDocument, () => {
      throw new Error('This account is linked now');
    });
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByTestId('wa-link-panel');
    await press('wa-cancel-linking');
    expect(await screen.findByTestId('wa-link-error')).toHaveTextContent(
      /This account is linked now/,
    );
    expect(screen.getByTestId('wa-qr')).toBeOnTheScreen();
  });

  it('lists the account once its phone scanned the code', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByTestId('wa-qr');
    accounts = [waAccount(), waAccount({ id: 'acc2', phone: '919800000002', name: 'Duncit Pune' })];
    // Restarting reads the list again, as the next poll would.
    await press('wa-connect');
    expect(await screen.findByText('Duncit Pune (+919800000002)')).toBeOnTheScreen();
    expect(screen.getByText('2 accounts connected')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-link-panel')).toBeNull();
  });
});

describe('WhatsApp Lead Generator — linking with a phone number', () => {
  it('asks for the code of the number typed, and shows it to enter on the phone', async () => {
    await openCodeForm();
    expect(screen.getByText('Phone number with country code')).toBeOnTheScreen();
    expect(screen.getByText('For example +91 98111 12222')).toBeOnTheScreen();
    type('+91 98111-12222');
    await press('wa-pairing-submit');
    expect(varsOf(docs.CrmAppWhatsappPairingCodeDocument)).toEqual([
      { phone: '919811112222', account_id: 'acc2' },
    ]);
    expect(await screen.findByTestId('wa-pairing-code')).toHaveTextContent('ABCD-1234');
    expect(screen.getByText(/Link with phone number, and enter this code:/)).toBeOnTheScreen();
    expect(screen.getByText('Get a new code')).toBeOnTheScreen();
  });

  it('refuses a missing or impossible number without asking the server', async () => {
    await openCodeForm();
    await press('wa-pairing-submit');
    expect(await screen.findByTestId('wa-pairing-phone-error')).toHaveTextContent(
      'Enter the phone number',
    );
    type('98x');
    await press('wa-pairing-submit');
    expect(screen.getByTestId('wa-pairing-phone-error')).toHaveTextContent(
      'Enter the number with its country code, such as +91 98111 12222',
    );
    expect(callsTo(docs.CrmAppWhatsappPairingCodeDocument)).toHaveLength(0);
  });

  it('says why no code was given, and drops the old code when a new one is asked for', async () => {
    await openCodeForm();
    type('919811112222');
    await press('wa-pairing-submit');
    expect(await screen.findByTestId('wa-pairing-code')).toBeOnTheScreen();
    answers.set(docs.CrmAppWhatsappPairingCodeDocument, () => {
      throw new Error('WhatsApp is not ready for a code yet');
    });
    await press('wa-pairing-submit');
    expect(await screen.findByTestId('wa-pairing-error')).toHaveTextContent(
      /WhatsApp is not ready for a code yet/,
    );
    expect(screen.queryByTestId('wa-pairing-code')).toBeNull();
    expect(screen.getByText('Get the code')).toBeOnTheScreen();
    answers.set(docs.CrmAppWhatsappPairingCodeDocument, () => ({ waPairingCode: 'WXYZ-9876' }));
    await press('wa-pairing-submit');
    expect(await screen.findByTestId('wa-pairing-code')).toHaveTextContent('WXYZ-9876');
    expect(screen.queryByTestId('wa-pairing-error')).toBeNull();
  });

  it('goes back to scanning the QR', async () => {
    await openCodeForm();
    expect(screen.getByTestId('wa-pairing-form')).toBeOnTheScreen();
    expect(screen.getByText('Scan the QR code instead')).toBeOnTheScreen();
    await press('wa-link-with-number');
    expect(screen.queryByTestId('wa-pairing-form')).toBeNull();
    expect(screen.getByText('Link with a phone number instead')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-qr')).toBeOnTheScreen();
  });

  it('waits for the gateway: no code can be asked for before there is a QR', async () => {
    answers.set(docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: null } }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByTestId('wa-qr-waiting')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-link-with-number')).toBeDisabled();
  });

  it('keeps the code form open when the QR runs out meanwhile', async () => {
    await openCodeForm();
    answers.set(docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: null } }));
    expect(await screen.findByTestId('wa-qr-waiting', {}, { timeout: 4000 })).toBeOnTheScreen();
    expect(screen.getByTestId('wa-pairing-form')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-link-with-number')).toBeEnabled();
  });
});
