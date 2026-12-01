import { act, fireEvent, screen } from '@testing-library/react-native';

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

/** Extract from the browser: start a job, see it run, and the list refresh once it finishes. */

const request = gqlRequest as jest.Mock;
const CONNECTED = waAccount();
const job = (status: string) => ({
  id: 'job-1',
  status,
  total: 0,
  processed: 0,
  valid: 0,
  communities: 0,
  groups: 0,
  members: 0,
  hidden: 0,
  named: 0,
  already_leads: 0,
  duncit_users: 0,
  account_phone: null,
  accounts_total: 1,
  accounts_done: 0,
  error: null,
});
const PERSON = {
  id: 'u1',
  phone: '919000000001',
  display_name: 'Ravi Kumar',
  groups: [],
  communities: [],
  groups_count: 0,
  admin_of: 0,
  messages_count: 0,
  accounts: ['919812345678'],
};
let current: ReturnType<typeof job> | null = null;
let people: (typeof PERSON)[] = [];
type Handler = () => unknown;
const serve = (overrides: Map<unknown, Handler> = new Map()) =>
  request.mockImplementation(async (doc: unknown) => {
    const handler = overrides.get(doc);
    if (handler) return handler();
    if (doc === docs.CrmAppWhatsappAccountsDocument) return { waAccounts: [CONNECTED] };
    if (doc === docs.CrmAppWhatsappContactFacetsDocument)
      return { waContactFacets: { accounts: [], groups: [], communities: [] } };
    if (doc === docs.CrmAppWhatsappExtractionDocument) return { waExtraction: current };
    if (doc === docs.CrmAppWhatsappContactsDocument)
      return { waContacts: { total: people.length, items: people } };
    if (doc === docs.CrmAppWhatsappStartExtractionDocument) {
      current = job('RUNNING');
      return { waStartExtraction: { id: 'job-1' } };
    }
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const SLOW = { timeout: 3000 };

beforeEach(() => {
  jest.clearAllMocks();
  current = null;
  people = [];
  serve();
});

afterEach(() => {
  useWaExtraction.getState().stop();
});

describe('WhatsApp Lead Generator — Extract', () => {
  it('starts an extraction, shows it running, and refreshes the list once it finishes', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(
      await screen.findByText('No people here. Extract contacts, or clear the filters.', {}, SLOW),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Extracting never creates leads. Filter, select people and add them.'),
    ).toBeOnTheScreen();

    await press('wa-extract');
    expect(callsTo(docs.CrmAppWhatsappStartExtractionDocument)[0]?.[1]).toEqual({
      input: { read_messages: false },
    });
    expect(await screen.findByText('Extracting')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-extract')).toBeDisabled();
    expect(screen.getByTestId('wa-extract-running')).toBeOnTheScreen();
    expect(useWaExtraction.getState().open).toBe(true);

    current = { ...job('DONE'), processed: 3 };
    people = [PERSON];
    const reads = callsTo(docs.CrmAppWhatsappContactsDocument).length;
    const facets = callsTo(docs.CrmAppWhatsappContactFacetsDocument).length;
    await act(() => useWaExtraction.getState().load());
    expect(await screen.findByText('Ravi Kumar', {}, SLOW)).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppWhatsappContactsDocument)).toHaveLength(reads + 1);
    expect(callsTo(docs.CrmAppWhatsappContactFacetsDocument)).toHaveLength(facets + 1);

    // The same finished job read again does not refresh the list a second time.
    await act(() => useWaExtraction.getState().load());
    expect(callsTo(docs.CrmAppWhatsappContactsDocument)).toHaveLength(reads + 1);
  });

  it('can read recent group messages too', async () => {
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByTestId('wa-extract');
    await press('wa-extract-more');
    await press('wa-extract-sheet-messages');
    expect(callsTo(docs.CrmAppWhatsappStartExtractionDocument)[0]?.[1]).toEqual({
      input: { read_messages: true },
    });
  });

  it('finds hidden numbers and reads the people again, or says none were shown', async () => {
    let found = 3;
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppWhatsappFindHiddenDocument, () => ({ waResolveHiddenNumbers: found })],
      ]),
    );
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByText(/No people here/, {}, SLOW);
    const reads = callsTo(docs.CrmAppWhatsappContactsDocument).length;
    await press('wa-extract-more');
    await press('wa-extract-sheet-hidden');
    expect(await screen.findByText('3 hidden numbers found')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppWhatsappContactsDocument)).toHaveLength(reads + 1);
    found = 0;
    await press('wa-extract-more');
    await press('wa-extract-sheet-hidden');
    expect(await screen.findByText('WhatsApp did not show any more numbers.')).toBeOnTheScreen();
  });

  it('shows why an extraction or a look-up could not start', async () => {
    serve(
      new Map<unknown, Handler>([
        [
          docs.CrmAppWhatsappStartExtractionDocument,
          () => Promise.reject(new Error('Session not connected')),
        ],
      ]),
    );
    renderWithTheme(<WhatsAppGeneratorScreen />);
    await screen.findByTestId('wa-extract');
    await press('wa-extract');
    expect(await screen.findByText('Session not connected')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-extract-running')).toBeNull();
  });

  it('shows why a list could not be read, and reads it again', async () => {
    serve(
      new Map<unknown, Handler>([
        [docs.CrmAppWhatsappContactsDocument, () => Promise.reject(new Error('Cache unavailable'))],
      ]),
    );
    renderWithTheme(<WhatsAppGeneratorScreen />);
    expect(await screen.findByText('Cache unavailable', {}, SLOW)).toBeOnTheScreen();
    people = [PERSON];
    serve();
    await press('state-retry');
    expect(await screen.findByText('Ravi Kumar', {}, SLOW)).toBeOnTheScreen();
  });
});
