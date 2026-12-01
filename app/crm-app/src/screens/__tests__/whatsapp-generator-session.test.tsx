import { act, configure, fireEvent, screen } from '@testing-library/react-native';
import { WA_MAX_ERROR_RESTARTS, WA_POLL_MS, WA_STUCK_RESTART_MS } from '@duncit/utils';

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

/** Linking over time: polling an account that is booting, its automatic restarts and their limits. */

// The whole screen draws at once here; a busy machine needs more than the default second.
configure({ asyncUtilTimeout: 4000 });

const request = gqlRequest as jest.Mock;
const WAITING = 'Getting the QR code. This can take up to two minutes.';
const QR = 'data:image/png;base64,UVI=';
const booting = (status: WaAccount['status'], o: Partial<WaAccount> = {}) =>
  waAccount({
    status,
    phone: null,
    name: null,
    is_linked: false,
    connected_at: null,
    ...o,
  });
const never = () => new Promise(() => undefined);

type Vars = Record<string, unknown>;
type Handler = (vars: Vars) => unknown;
let answers: Map<unknown, Handler>;
/** The list as each read in turn answers it; the last one repeats. */
const lists = (...answered: WaAccount[][]) => {
  let read = 0;
  answers.set(docs.CrmAppWhatsappAccountsDocument, () => {
    const waAccounts = answered[Math.min(read, answered.length - 1)];
    read += 1;
    return { waAccounts };
  });
};
const statuses = (...all: WaAccount['status'][]) => lists(...all.map((s) => [booting(s)]));
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const reads = () => callsTo(docs.CrmAppWhatsappAccountsDocument).length;
const connects = () => callsTo(docs.CrmAppWhatsappConnectDocument).map(([, vars]) => vars);

// One poll interval per act, so each read's answer lands before the next tick.
const advance = async (ms: number) => {
  for (let elapsed = 0; elapsed < ms; elapsed += WA_POLL_MS) {
    await act(async () => {
      jest.advanceTimersByTime(Math.min(WA_POLL_MS, ms - elapsed));
    });
  }
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  answers = new Map<unknown, Handler>([
    [docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: null } })],
    [docs.CrmAppWhatsappExtractionDocument, () => ({ waExtraction: null })],
    [docs.CrmAppWhatsappConnectDocument, ({ account_id }) => ({ waConnect: { id: account_id } })],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Vars = {}) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
});

afterEach(() => {
  useWaExtraction.getState().stop();
  jest.useRealTimers();
});

describe('WhatsApp accounts over time — reading', () => {
  it('reads the accounts and the QR every few seconds while one is booting', async () => {
    statuses('CONNECTING');
    let code: string | null = null;
    answers.set(docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: code } }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText(WAITING);
    const before = { list: reads(), qr: callsTo(docs.CrmAppWhatsappQrDocument).length };
    code = QR;
    await advance(WA_POLL_MS * 2);
    expect(screen.getByTestId('wa-qr').props.source).toEqual({ uri: QR });
    expect(reads()).toBe(before.list + 2);
    expect(callsTo(docs.CrmAppWhatsappQrDocument)).toHaveLength(before.qr + 2);
    expect(connects()).toEqual([]);
  });

  it('stops reading once the account is connected', async () => {
    lists([booting('CONNECTING')], [waAccount()]);
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText(WAITING);
    await advance(WA_POLL_MS);
    expect(screen.getByTestId('wa-account-default')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-link-panel')).toBeNull();
    const before = { list: reads(), qr: callsTo(docs.CrmAppWhatsappQrDocument).length };
    await advance(WA_POLL_MS * 4);
    expect(reads()).toBe(before.list);
    expect(callsTo(docs.CrmAppWhatsappQrDocument)).toHaveLength(before.qr);
  });

  it('never asks again before the last answer is in', async () => {
    let calls = 0;
    answers.set(docs.CrmAppWhatsappAccountsDocument, () => {
      calls += 1;
      return calls === 1 ? { waAccounts: [booting('CONNECTING')] } : never();
    });
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText(WAITING);
    await advance(WA_POLL_MS * 4);
    expect(calls).toBe(2);
  });

  it('asks nothing more once the screen is left, also when an answer was on its way', async () => {
    const onTheWay: (() => void)[] = [];
    statuses('CONNECTING');
    const { unmount } = renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText(WAITING);
    const later = (value: unknown) => () =>
      new Promise((resolve) => {
        onTheWay.push(() => resolve(value));
      });
    answers.set(
      docs.CrmAppWhatsappAccountsDocument,
      later({ waAccounts: [booting('CONNECTING')] }),
    );
    answers.set(docs.CrmAppWhatsappQrDocument, later({ waQr: { qr_code: QR } }));
    await advance(WA_POLL_MS);
    expect(onTheWay).toHaveLength(2);
    unmount();
    await act(async () => onTheWay.forEach((answer) => answer()));
    await advance(WA_POLL_MS * 3);
    expect(onTheWay).toHaveLength(2);
  });

  it('keeps what is shown, and keeps reading, when a read of the list or the QR fails', async () => {
    statuses('CONNECTING');
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText(WAITING);
    const list = answers.get(docs.CrmAppWhatsappAccountsDocument);
    const fail = () => {
      throw new Error('Gateway timeout');
    };
    answers.set(docs.CrmAppWhatsappAccountsDocument, fail);
    answers.set(docs.CrmAppWhatsappQrDocument, fail);
    await advance(WA_POLL_MS);
    expect(screen.getByText(WAITING)).toBeOnTheScreen();
    expect(screen.queryByText('Gateway timeout')).toBeNull();
    answers.set(docs.CrmAppWhatsappAccountsDocument, (vars) => list?.(vars));
    answers.set(docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: QR } }));
    await advance(WA_POLL_MS);
    expect(screen.getByTestId('wa-qr')).toBeOnTheScreen();
  });

  it('leaves an old QR behind when linking starts over', async () => {
    lists([booting('CONNECTING')], [booting('DISCONNECTED')], [booting('CONNECTING')]);
    answers.set(docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: QR } }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByTestId('wa-qr');
    await advance(WA_POLL_MS);
    expect(screen.getByText('Linking is off. Start it to get a new QR code.')).toBeOnTheScreen();
    answers.set(docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: null } }));
    await act(async () => fireEvent.press(screen.getByTestId('wa-connect')));
    expect(await screen.findByText(WAITING)).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-qr')).toBeNull();
  });
});

describe('WhatsApp accounts over time — restarts', () => {
  it('restarts an account that fails while it is booting', async () => {
    statuses('CONNECTING', 'ERROR', 'CONNECTING');
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText(WAITING);
    await advance(WA_POLL_MS * 2);
    expect(connects()).toEqual([{ restart: true, account_id: 'default' }]);
    expect(screen.getByText(WAITING)).toBeOnTheScreen();
  });

  it(`gives up after ${WA_MAX_ERROR_RESTARTS} automatic restarts`, async () => {
    statuses('CONNECTING', 'ERROR', 'CONNECTING', 'ERROR', 'CONNECTING', 'ERROR', 'ERROR');
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText(WAITING);
    await advance(WA_POLL_MS * 12);
    expect(connects()).toHaveLength(WA_MAX_ERROR_RESTARTS);
    expect(screen.getByText('Restart connection')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-connect')).toBeEnabled();
  });

  it('retries a start that answers with a failed account, without waiting for a poll', async () => {
    statuses('ERROR', 'ERROR', 'CONNECTING');
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByText(WAITING)).toBeOnTheScreen();
    // The start of its own, then one retry.
    expect(connects()).toEqual([
      { restart: true, account_id: 'default' },
      { restart: true, account_id: 'default' },
    ]);
  });

  it('retries an account that was just added and failed to start', async () => {
    lists([waAccount()], [waAccount(), booting('ERROR', { id: 'acc9' })]);
    answers.set(docs.CrmAppWhatsappAddAccountDocument, () => ({ waAddAccount: { id: 'acc9' } }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    const add = await screen.findByTestId('wa-account-add');
    await act(async () => fireEvent.press(add));
    await advance(WA_POLL_MS * 4);
    expect(connects()).toEqual(
      Array.from({ length: WA_MAX_ERROR_RESTARTS }, () => ({ restart: true, account_id: 'acc9' })),
    );
  });

  it('does not retry an account nobody started on this visit', async () => {
    const failed = waAccount({
      id: 'acc2',
      status: 'ERROR',
      phone: '919800000002',
      connected_at: null,
    });
    lists([waAccount({ status: 'CONNECTING' }), failed], [waAccount(), failed]);
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByTestId('wa-account-acc2');
    await advance(WA_POLL_MS * 3);
    expect(screen.getByTestId('wa-account-acc2-status')).toHaveTextContent('Error');
    expect(connects()).toEqual([]);
  });

  it('does not start an account twice while its start is on its way', async () => {
    const dropped = waAccount({ id: 'acc2', status: 'ERROR', phone: '919800000002' });
    // The other account keeps the list polled meanwhile.
    lists([waAccount({ status: 'CONNECTING' }), dropped]);
    answers.set(docs.CrmAppWhatsappConnectDocument, never);
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByTestId('wa-account-acc2');
    await advance(WA_POLL_MS * 3);
    expect(reads()).toBeGreaterThan(2);
    expect(connects()).toEqual([{ restart: true, account_id: 'acc2' }]);
  });

  it('restarts once by itself when no QR arrives in time', async () => {
    statuses('CONNECTING');
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText(WAITING);
    await advance(WA_STUCK_RESTART_MS - 1000);
    expect(connects()).toEqual([]);
    await advance(2000);
    expect(connects()).toEqual([{ restart: true, account_id: 'default' }]);
    await advance(WA_STUCK_RESTART_MS + WA_POLL_MS);
    expect(connects()).toHaveLength(1);
  });

  it('does not count a restart under way as another when the QR is late', async () => {
    statuses('CONNECTING');
    answers.set(docs.CrmAppWhatsappConnectDocument, never);
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText(WAITING);
    await advance(WA_STUCK_RESTART_MS - WA_POLL_MS);
    await act(async () => fireEvent.press(screen.getByTestId('wa-connect')));
    await advance(WA_POLL_MS * 2);
    expect(connects()).toEqual([{ restart: true, account_id: 'default' }]);
  });

  it('does not restart a session whose QR is waiting to be scanned', async () => {
    statuses('CONNECTING');
    answers.set(docs.CrmAppWhatsappQrDocument, () => ({ waQr: { qr_code: QR } }));
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByTestId('wa-qr');
    await advance(WA_STUCK_RESTART_MS + WA_POLL_MS);
    expect(connects()).toEqual([]);
  });
});
