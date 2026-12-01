import { act, fireEvent, screen } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';

import { useLeadEvents } from '@/features/wa-leads/leadEvents';
import * as docs from '@/graphql/waBroadcasts';
import * as ops from '@/graphql/waOps';
import { CrmAppWhatsappAccountsDocument } from '@/graphql/whatsappGenerator';
import { gqlRequest } from '@/services/graphql.client';
import { uploadFile } from '@/services/upload';
import { renderWithTheme, waAccount } from '@/test-utils';
import { BulkSendScreen } from '../user-leads/send/BulkSendScreen';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/services/upload', () => ({ uploadFile: jest.fn() }));
const mockNav = { navigate: jest.fn(), replace: jest.fn(), setOptions: jest.fn() };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: { selection: { ids: ['u1', 'u2'] }, count: 2 } }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

/** The bulk send wizard: the message, who gets it and who does not, then a clear yes. */

const request = gqlRequest as jest.Mock;
const PREVIEW = {
  matched: 2,
  eligible: 1,
  do_not_campaign: 1,
  opted_out: 0,
  cooldown: 0,
  not_on_whatsapp: 0,
  blocked: 1,
  first_contacts: 1,
  per_day: 60,
  days: 1,
  warnings: ['MOSTLY_STRANGERS', 'HAS_LINK'],
  sample: [{ phone: '919811000001', name: 'Asha', text: 'Hi Asha, join us' }],
};
let health: string;
type Handler = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Handler>;
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const write = async () => {
  fireEvent.changeText(screen.getByTestId('wa-broadcast-name'), ' Sunday ');
  fireEvent.changeText(screen.getByTestId('wa-broadcast-text'), 'Hi ');
  await press('wa-broadcast-insert-{{name|there}}');
};

beforeEach(() => {
  jest.clearAllMocks();
  health = 'OK';
  answers = new Map<unknown, Handler>([
    [CrmAppWhatsappAccountsDocument, () => ({ waAccounts: [waAccount()] })],
    [docs.CrmAppWaPreviewBroadcastDocument, () => ({ waPreviewBroadcast: PREVIEW })],
    [
      docs.CrmAppWaCreateBroadcastDocument,
      () => ({ waCreateBroadcast: { id: 'b9', status: 'RUNNING' } }),
    ],
    [
      ops.CrmAppWaOpsStatusDocument,
      () => ({
        waSafety: { health, reasons: [] },
        waLogSummary: { open_errors: 0, open_warnings: 0 },
      }),
    ],
  ]);
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected operation');
    return answer(vars);
  });
});

describe('BulkSendScreen', () => {
  it('refuses a message without a name or text', async () => {
    renderWithTheme(<BulkSendScreen />);
    expect(mockNav.setOptions).toHaveBeenCalledWith({ title: 'Send a message to 2 leads' });
    expect(screen.getByTestId('wa-send-step')).toHaveTextContent('Step 1 of 3');
    await press('wa-send-next');
    expect(await screen.findByText('Enter a name.')).toBeOnTheScreen();
    expect(screen.getByText('Write a message.')).toBeOnTheScreen();
    expect(callsTo(docs.CrmAppWaPreviewBroadcastDocument)).toHaveLength(0);
  });

  it('checks who gets it and why others do not, then sends only with the person’s word', async () => {
    const { sends } = useLeadEvents.getState();
    renderWithTheme(<BulkSendScreen />);
    await write();
    expect(screen.getByTestId('wa-broadcast-text')).toHaveProp('value', 'Hi {{name|there}}');
    await press('wa-send-next');
    expect(callsTo(docs.CrmAppWaPreviewBroadcastDocument)[0]?.[1]).toEqual({
      selection: { ids: ['u1', 'u2'] },
      text: 'Hi {{name|there}}',
      account_id: null,
    });
    expect(await screen.findByTestId('stat-eligible')).toHaveProp('aria-label', 'Will get it: 1');
    expect(screen.getByText('Flagged do not include in campaigns: 1')).toBeOnTheScreen();
    expect(screen.queryByText(/Written to recently/)).toBeNull();
    expect(screen.getByText(/Most of these people never wrote/)).toBeOnTheScreen();
    expect(screen.getByText('Hi Asha, join us')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'At your sending limits about 60 messages go out a day, so this takes about a day.',
      ),
    ).toBeOnTheScreen();
    await press('wa-send-next');
    expect(screen.getByText('“Sunday” will be sent to 1 person.')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-send-start')).toBeDisabled();
    await press('wa-send-agree');
    await press('wa-send-start');
    expect(callsTo(docs.CrmAppWaCreateBroadcastDocument)[0]?.[1]).toEqual({
      input: {
        name: 'Sunday',
        kind: 'TEXT',
        text: 'Hi {{name|there}}',
        media_url: '',
        file_name: '',
        mime_type: '',
        selection: { ids: ['u1', 'u2'] },
        start: true,
      },
    });
    expect(mockNav.replace).toHaveBeenCalledWith('WaBroadcast', { id: 'b9', created: 'started' });
    // The list behind it lets go of the leads that were just written to.
    expect(useLeadEvents.getState().sends).toBe(sends + 1);
  });

  it('says how many days a long one takes', async () => {
    answers.set(docs.CrmAppWaPreviewBroadcastDocument, () => ({
      waPreviewBroadcast: { ...PREVIEW, days: 4 },
    }));
    renderWithTheme(<BulkSendScreen />);
    await write();
    await press('wa-send-next');
    expect(
      await screen.findByText(
        'At your sending limits about 60 messages go out a day, so this takes about 4 days.',
      ),
    ).toBeOnTheScreen();
  });

  it('goes out from the account chosen, which the check is made for too', async () => {
    answers.set(CrmAppWhatsappAccountsDocument, () => ({
      waAccounts: [
        waAccount(),
        waAccount({ id: 'acc2', phone: '919800000002', name: 'Duncit Pune' }),
        waAccount({ id: 'acc3', status: 'ERROR', phone: '919800000003', name: null }),
      ],
    }));
    renderWithTheme(<BulkSendScreen />);
    expect(await screen.findByTestId('wa-send-from')).toHaveProp(
      'aria-label',
      'Send from: The first connected account',
    );
    await press('wa-send-from');
    // Only connected accounts can send.
    expect(screen.queryByTestId('wa-send-from-acc3')).toBeNull();
    await press('wa-send-from-acc2');
    expect(screen.getByTestId('wa-send-from')).toHaveProp(
      'aria-label',
      'Send from: Duncit Pune (+919800000002)',
    );
    await write();
    await press('wa-send-next');
    expect(callsTo(docs.CrmAppWaPreviewBroadcastDocument)[0]?.[1]).toMatchObject({
      account_id: 'acc2',
    });
    await screen.findByTestId('stat-eligible');
    expect(screen.queryByTestId('wa-send-from')).toBeNull();
    await press('wa-send-next');
    await press('wa-send-draft');
    expect(callsTo(docs.CrmAppWaCreateBroadcastDocument)[0]?.[1].input).toMatchObject({
      account_id: 'acc2',
      start: false,
    });
  });

  it('leaves the account to the server again when the choice is taken back', async () => {
    answers.set(CrmAppWhatsappAccountsDocument, () => ({
      waAccounts: [waAccount(), waAccount({ id: 'acc2', phone: '919800000002', name: null })],
    }));
    renderWithTheme(<BulkSendScreen />);
    await screen.findByTestId('wa-send-from');
    await press('wa-send-from');
    await press('wa-send-from-acc2');
    await press('wa-send-from');
    await press('wa-send-from-');
    await write();
    await press('wa-send-next');
    await screen.findByTestId('stat-eligible');
    await press('wa-send-next');
    await press('wa-send-draft');
    expect(callsTo(docs.CrmAppWaCreateBroadcastDocument)[0]?.[1].input).not.toHaveProperty(
      'account_id',
    );
  });

  it('saves a draft without the word, and forgets the word when the message changes', async () => {
    renderWithTheme(<BulkSendScreen />);
    await write();
    await press('wa-send-next');
    await screen.findByTestId('stat-eligible');
    await press('wa-send-next');
    await press('wa-send-agree');
    expect(screen.getByTestId('wa-send-agree')).toBeChecked();
    await press('wa-send-back');
    await press('wa-send-back');
    // What was written is still there.
    expect(screen.getByTestId('wa-broadcast-name')).toHaveProp('value', ' Sunday ');
    await press('wa-send-next');
    await screen.findByTestId('stat-eligible');
    await press('wa-send-next');
    expect(screen.getByTestId('wa-send-agree')).not.toBeChecked();
    await press('wa-send-draft');
    expect(callsTo(docs.CrmAppWaCreateBroadcastDocument)[0]?.[1].input).toMatchObject({
      start: false,
    });
    expect(mockNav.replace).toHaveBeenCalledWith('WaBroadcast', { id: 'b9', created: 'drafted' });
  });

  it('stops at the check when nobody would get it, or it could not be counted', async () => {
    answers.set(docs.CrmAppWaPreviewBroadcastDocument, () => ({
      waPreviewBroadcast: { ...PREVIEW, eligible: 0, warnings: [], sample: [], do_not_campaign: 0 },
    }));
    const { unmount } = renderWithTheme(<BulkSendScreen />);
    await write();
    await press('wa-send-next');
    expect(await screen.findByTestId('wa-nobody')).toBeOnTheScreen();
    expect(screen.queryByText(/At your sending limits/)).toBeNull();
    expect(screen.queryByTestId('wa-left-out')).toBeNull();
    expect(screen.getByTestId('wa-send-next')).toBeDisabled();
    unmount();
    answers.set(docs.CrmAppWaPreviewBroadcastDocument, () => {
      throw new Error('Counting failed');
    });
    renderWithTheme(<BulkSendScreen />);
    await write();
    await press('wa-send-next');
    expect(await screen.findByText('Counting failed')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-send-next')).toBeDisabled();
  });

  it('cannot start while sending is stopped, and shows why creating it failed', async () => {
    health = 'STOP';
    answers.set(docs.CrmAppWaCreateBroadcastDocument, () => {
      throw new Error('Not connected');
    });
    renderWithTheme(<BulkSendScreen />);
    await write();
    await press('wa-send-next');
    await screen.findByTestId('stat-eligible');
    await press('wa-send-next');
    expect(await screen.findByTestId('wa-send-stopped')).toBeOnTheScreen();
    await press('wa-send-agree');
    expect(screen.getByTestId('wa-send-start')).toBeDisabled();
    await press('wa-send-draft');
    expect(await screen.findByTestId('wa-send-error')).toHaveTextContent(/Not connected/);
    expect(mockNav.replace).not.toHaveBeenCalled();
  });

  it('carries a picture with a caption, and takes a draft from AI', async () => {
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///p.png', fileName: 'p.png', mimeType: 'image/png', fileSize: 10 }],
    });
    (uploadFile as jest.Mock).mockResolvedValue('https://cdn.duncit.com/p.png');
    answers.set(ops.CrmAppWaAiWriteDocument, () => ({
      waAiWriteMessage: { text: 'Hi {{first_name|there}}!' },
    }));
    renderWithTheme(<BulkSendScreen />);
    fireEvent.changeText(screen.getByTestId('wa-broadcast-name'), 'Sunday');
    await press('wa-broadcast-ai');
    fireEvent.changeText(screen.getByTestId('wa-ai-goal'), 'Football');
    await press('wa-ai-write');
    expect(callsTo(ops.CrmAppWaAiWriteDocument)[0]?.[1].input).toMatchObject({ lead_id: null });
    await press('wa-ai-use');
    expect(screen.getByTestId('wa-broadcast-text')).toHaveProp('value', 'Hi {{first_name|there}}!');
    await press('wa-media-pick');
    await press('wa-media-sheet-photo');
    expect(await screen.findByText('Image: p.png')).toBeOnTheScreen();
    expect(screen.getByText('Caption')).toBeOnTheScreen();
    expect(screen.getByText('24 of 1024 characters')).toBeOnTheScreen();
    await press('wa-media-remove');
    expect(screen.getByText('24 of 4096 characters')).toBeOnTheScreen();
    await press('wa-media-pick');
    await press('wa-media-sheet-photo');
    await press('wa-send-next');
    await screen.findByTestId('stat-eligible');
    await press('wa-send-next');
    await press('wa-send-draft');
    expect(callsTo(docs.CrmAppWaCreateBroadcastDocument)[0]?.[1].input).toMatchObject({
      kind: 'IMAGE',
      media_url: 'https://cdn.duncit.com/p.png',
      mime_type: 'image/png',
    });
  });

  it('starts an empty message with a placeholder, and keeps it when the AI sheet is closed', async () => {
    renderWithTheme(<BulkSendScreen />);
    await press('wa-broadcast-insert-{{city}}');
    expect(screen.getByTestId('wa-broadcast-text')).toHaveProp('value', '{{city}}');
    fireEvent.changeText(screen.getByTestId('wa-broadcast-text'), 'Hello ');
    await press('wa-broadcast-insert-{{area}}');
    expect(screen.getByTestId('wa-broadcast-text')).toHaveProp('value', 'Hello {{area}}');
    await press('wa-broadcast-ai');
    expect(screen.getByTestId('wa-ai-sheet')).toBeOnTheScreen();
    await press('wa-ai-sheet-close');
    expect(screen.queryByTestId('wa-ai-sheet')).toBeNull();
    expect(screen.getByTestId('wa-broadcast-text')).toHaveProp('value', 'Hello {{area}}');
    expect(callsTo(ops.CrmAppWaAiWriteDocument)).toHaveLength(0);
  });

  it('puts a placeholder where the cursor is, over what is selected', async () => {
    renderWithTheme(<BulkSendScreen />);
    const box = screen.getByTestId('wa-broadcast-text');
    const select = (start: number, end: number) =>
      fireEvent(box, 'selectionChange', { nativeEvent: { selection: { start, end } } });
    fireEvent.changeText(box, 'Hi friend, see you');
    select(3, 9);
    await press('wa-broadcast-insert-{{first_name|there}}');
    expect(box).toHaveProp('value', 'Hi {{first_name|there}}, see you');
    // The next one goes after it, not over it.
    await press('wa-broadcast-insert-{{city}}');
    expect(box).toHaveProp('value', 'Hi {{first_name|there}}{{city}}, see you');
    select(0, 0);
    await press('wa-broadcast-insert-{{area}}');
    expect(box).toHaveProp('value', '{{area}}Hi {{first_name|there}}{{city}}, see you');
  });

  it('puts a placeholder at the end of a text AI wrote, wherever the cursor was before', async () => {
    answers.set(ops.CrmAppWaAiWriteDocument, () => ({ waAiWriteMessage: { text: 'Hello' } }));
    renderWithTheme(<BulkSendScreen />);
    const box = screen.getByTestId('wa-broadcast-text');
    fireEvent.changeText(box, 'Some text');
    fireEvent(box, 'selectionChange', { nativeEvent: { selection: { start: 1, end: 1 } } });
    await press('wa-broadcast-ai');
    fireEvent.changeText(screen.getByTestId('wa-ai-goal'), 'Football');
    await press('wa-ai-write');
    await press('wa-ai-use');
    await press('wa-broadcast-insert-{{city}}');
    expect(box).toHaveProp('value', 'Hello{{city}}');
  });

  it('shows how far an upload is, and keeps the button off while it runs', async () => {
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///p.png', fileName: 'p.png', mimeType: 'image/png', fileSize: 10 }],
    });
    let done: (url: string) => void = () => undefined;
    let report: (percent: number) => void = () => undefined;
    (uploadFile as jest.Mock).mockImplementation((_file, _folder, { onProgress }) => {
      report = onProgress;
      return new Promise((resolve) => (done = resolve));
    });
    renderWithTheme(<BulkSendScreen />);
    await press('wa-media-pick');
    await press('wa-media-sheet-photo');
    expect(screen.getByText('Uploading 0%')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-media-pick')).toBeDisabled();
    act(() => report(40));
    expect(screen.getByText('Uploading 40%')).toBeOnTheScreen();
    expect(screen.getByTestId('wa-media-progress').props.accessibilityValue).toMatchObject({
      now: 40,
    });
    await act(async () => done('https://cdn.duncit.com/p.png'));
    expect(await screen.findByText('Image: p.png')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-media-progress')).toBeNull();
  });

  it('says why a file was not attached', async () => {
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockRejectedValue(new Error('No access'));
    renderWithTheme(<BulkSendScreen />);
    await press('wa-media-pick');
    await press('wa-media-sheet-photo');
    expect(await screen.findByTestId('wa-media-error')).toHaveTextContent('No access');
  });
});
