import { Share } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

import {
  DeleteVenueSmartTableDocument,
  RotateVenueSmartTableQrDocument,
  SaveVenueSmartTableDocument,
  SetVenueSmartTableStatusDocument,
  VenueSmartTableDocument,
  VenueSmartTableQrCodeDocument,
} from '../queries';
import { TABLES_SCREENS } from '../routes';
import { TableDetailScreen } from '../TableDetailScreen';

type Handler = (vars: Record<string, unknown>) => unknown;
const mockRoutes = new Map<unknown, Handler>();
const mockRequest = jest.fn((doc: unknown, vars: Record<string, unknown>) => {
  const handler = mockRoutes.get(doc);
  return handler ? Promise.resolve().then(() => handler(vars)) : new Promise(() => undefined);
});
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (doc: unknown, vars: Record<string, unknown>) => mockRequest(doc, vars),
}));

let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
let mockFocused = true;
jest.mock('@/hooks/usePublicFinance', () => ({ usePublicFinance: () => ({ currency: '₹' }) }));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack, canGoBack: () => true }),
  useIsFocused: () => mockFocused,
  useRoute: () => ({ params: { id: 't1' } }),
}));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const DETAIL = {
  id: 't1',
  venue_id: 'v1',
  label: 'T1',
  area: 'Window',
  floor: 'Ground',
  seats: 4,
  sort: 3,
  status: 'IN_USE',
  status_changed_at: '2026-12-17T09:00:00.000Z',
  status_source: 'STAFF',
  qr_token: 'tok_aaaaaaaaaaaaaaaa',
  automations: { send_paid_to_kitchen: true, notify_staff: true, request_cleaning: false },
  open_order: null as {
    id: string;
    order_no: string;
    status: string;
    total_paise: number;
  } | null,
  history: [
    {
      kind: 'STATUS_CHANGED',
      at: '2026-12-17T09:00:00.000Z',
      to_status: 'IN_USE',
      actor_label: 'Owner',
    },
    { kind: 'QR_OPENED', at: '2026-12-17T08:00:00.000Z', to_status: null, actor_label: 'Guest' },
  ],
};
let detail: typeof DETAIL;
const detailCalls = () => mockRequest.mock.calls.filter(([doc]) => doc === VenueSmartTableDocument);

beforeEach(() => {
  jest.clearAllMocks();
  mockRoutes.clear();
  mockFlags = on(VENUE_SMART_FLAGS.TABLES);
  mockFocused = true;
  detail = { ...DETAIL };
  mockRoutes.set(VenueSmartTableDocument, () => ({ venueTable: detail }));
});

const render = async () => {
  renderWithProviders(<TableDetailScreen />);
  await screen.findByTestId('table-label');
};

describe('Table page: states', () => {
  it('is the VenueSmartTable stack screen', () => {
    expect(TABLES_SCREENS.VenueSmartTable).toBe(TableDetailScreen);
  });

  it('says it is switched off and asks nothing while TABLES is off', () => {
    mockFlags = undefined;
    renderWithProviders(<TableDetailScreen />);
    expect(screen.getByText('This is switched off')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('spins while the table loads', () => {
    mockRoutes.delete(VenueSmartTableDocument);
    renderWithProviders(<TableDetailScreen />);
    expect(screen.getByTestId('table-loading')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(VenueSmartTableDocument, { id: 't1' });
  });

  it('says a failed load plainly and loads again on Try again', async () => {
    mockRoutes.set(VenueSmartTableDocument, () => {
      mockRoutes.set(VenueSmartTableDocument, () => ({ venueTable: detail }));
      throw new Error('Table not found');
    });
    renderWithProviders(<TableDetailScreen />);
    expect(await screen.findByText('This table did not load.')).toBeTruthy();
    fireEvent.press(screen.getByTestId('table-failed-retry'));
    expect(await screen.findByTestId('table-label')).toBeTruthy();
  });

  it('shows the switched-off note when the server says the feature is off', async () => {
    mockRoutes.set(VenueSmartTableDocument, () => {
      throw new ApiError('off', 200, { code: 'FEATURE_DISABLED' });
    });
    renderWithProviders(<TableDetailScreen />);
    expect(await screen.findByText('This is switched off')).toBeTruthy();
  });
});

describe('Table page: the table', () => {
  it('shows its name, seats, place, status and history; no QR while TABLE_QR is off', async () => {
    await render();
    expect(screen.getByText('4 seats · Window · Ground')).toBeTruthy();
    expect(screen.getByTestId('table-status-IN_USE').props['aria-checked']).toBe(true);
    expect(screen.getByTestId('table-status-AVAILABLE').props['aria-checked']).toBe(false);
    expect(screen.getByText('Set to Occupied')).toBeTruthy();
    expect(screen.getByText('Menu opened from the QR')).toBeTruthy();
    expect(screen.getByText(/^Guest · /)).toBeTruthy();
    expect(screen.queryByTestId('table-qr')).toBeNull();
    // One dot for each step of the history, and the status beside the name.
    expect(screen.getAllByTestId(/^table-history-dot-/)).toHaveLength(2);
    expect(screen.getByTestId('table-summary-status')).toHaveTextContent('Occupied');
  });

  it('says how long it has been so, and that a camera said it while monitoring is on', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-17T09:08:00.000Z'));
    mockFlags = on(VENUE_SMART_FLAGS.TABLES, VENUE_SMART_FLAGS.TABLE_MONITORING);
    detail = { ...DETAIL, status_source: 'CAMERA' };
    await render();
    expect(screen.getByTestId('table-timing')).toHaveTextContent('8 min · Camera says occupied');
    clock.mockRestore();
  });

  it('leaves the camera out of the timing line while monitoring is off', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-17T09:08:00.000Z'));
    detail = { ...DETAIL, status_source: 'CAMERA' };
    await render();
    expect(screen.getByTestId('table-timing').props.children).toBe('8 min');
    clock.mockRestore();
  });

  it('says nothing has happened yet for a table with no history or place', async () => {
    detail = { ...DETAIL, area: '', floor: '', seats: 2, history: [] };
    await render();
    expect(screen.getByText('2 seats')).toBeTruthy();
    expect(screen.getByText('Nothing has happened at this table yet.')).toBeTruthy();
  });

  it('changes the status in one tap and reads the table again', async () => {
    const set = jest.fn(() => ({
      setVenueTableStatus: { id: 't1', status: 'CLEANING', status_source: 'STAFF' },
    }));
    mockRoutes.set(SetVenueSmartTableStatusDocument, set);
    await render();
    fireEvent.press(screen.getByTestId('table-status-IN_USE'));
    expect(set).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('table-status-CLEANING'));
    await waitFor(() => expect(detailCalls()).toHaveLength(2));
    expect(set).toHaveBeenCalledWith({ id: 't1', status: 'CLEANING' });
  });

  it('takes one status at a time and says when the change did not go through', async () => {
    const pending: { refuse?: (error: Error) => void } = {};
    mockRoutes.set(
      SetVenueSmartTableStatusDocument,
      () => new Promise((_resolve, reject) => (pending.refuse = reject)),
    );
    await render();
    fireEvent.press(screen.getByTestId('table-status-CLEANING'));
    fireEvent.press(screen.getByTestId('table-status-RESERVED'));
    expect(
      mockRequest.mock.calls.filter(([doc]) => doc === SetVenueSmartTableStatusDocument),
    ).toHaveLength(1);
    await waitFor(() => expect(pending.refuse).toBeDefined());
    pending.refuse?.(new Error(''));
    expect(await screen.findByText('The status did not change. Try again.')).toBeTruthy();
    expect(detailCalls()).toHaveLength(1);
  });

  it('saves a changed name and seats from Edit, then reads the table again', async () => {
    const save = jest.fn(() => ({ saveVenueTable: { id: 't1' } }));
    mockRoutes.set(SaveVenueSmartTableDocument, save);
    await render();
    fireEvent.press(screen.getByTestId('table-edit'));
    expect(screen.getByText('Edit table')).toBeTruthy();
    expect(screen.getByTestId('field-label').props.value).toBe('T1');
    fireEvent.changeText(screen.getByTestId('field-seats'), '6');
    fireEvent.press(screen.getByTestId('table-form-save'));
    await waitFor(() => expect(screen.queryByText('Edit table')).toBeNull());
    expect(save).toHaveBeenCalledWith({
      input: { id: 't1', venue_id: 'v1', label: 'T1', seats: 6, area: 'Window', floor: 'Ground' },
    });
    await waitFor(() => expect(detailCalls()).toHaveLength(2));
  });
});

it('Table page: Cancel closes Edit without saving', async () => {
  await render();
  fireEvent.press(screen.getByTestId('table-edit'));
  fireEvent.changeText(screen.getByTestId('field-seats'), '9');
  fireEvent.press(screen.getByTestId('table-form-cancel'));
  await waitFor(() => expect(screen.queryByText('Edit table')).toBeNull());
  expect(mockRequest.mock.calls.some(([doc]) => doc === SaveVenueSmartTableDocument)).toBe(false);
  expect(screen.getByText('4 seats · Window · Ground')).toBeTruthy();
});

describe('Table page: delete', () => {
  it('asks first, then deletes the table and goes back', async () => {
    const remove = jest.fn(() => ({ deleteVenueTable: true }));
    mockRoutes.set(DeleteVenueSmartTableDocument, remove);
    await render();
    fireEvent.press(screen.getByTestId('table-delete'));
    expect(screen.getByText('Delete T1?')).toBeTruthy();
    fireEvent.press(screen.getByTestId('table-delete-confirm-cancel'));
    expect(screen.queryByText('Delete T1?')).toBeNull();
    fireEvent.press(screen.getByTestId('table-delete'));
    fireEvent.press(screen.getByTestId('table-delete-confirm-confirm'));
    await waitFor(() => expect(mockGoBack).toHaveBeenCalledTimes(1));
    expect(remove).toHaveBeenCalledWith({ id: 't1' });
  });

  it('stays on the table and says so when the delete is refused', async () => {
    mockRoutes.set(DeleteVenueSmartTableDocument, () => {
      throw new Error('');
    });
    await render();
    fireEvent.press(screen.getByTestId('table-delete'));
    fireEvent.press(screen.getByTestId('table-delete-confirm-confirm'));
    expect(await screen.findByText('The table was not deleted. Try again.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Delete T1?')).toBeNull());
    expect(mockGoBack).not.toHaveBeenCalled();
  });
});

describe('Table page: the open order', () => {
  it('shows the bill open at the table and opens it at the counter', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.TABLES, VENUE_SMART_FLAGS.POS);
    detail = {
      ...DETAIL,
      open_order: { id: 'o9', order_no: 'B-0009', status: 'HELD', total_paise: 56000 },
    };
    await render();
    expect(screen.getByTestId('table-order-no')).toHaveTextContent('B-0009');
    expect(screen.getByTestId('table-order-line')).toHaveTextContent('On hold · ₹560');
    fireEvent.press(screen.getByLabelText('View order B-0009'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueSmartPosBill', { orderId: 'o9' });
  });

  it('says there is none, and reads the table again on the way back from a bill', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.TABLES, VENUE_SMART_FLAGS.POS);
    const { rerender } = renderWithProviders(<TableDetailScreen />);
    expect(await screen.findByTestId('table-order-none')).toHaveTextContent(
      'No open order at this table.',
    );
    mockFocused = false;
    rerender(<TableDetailScreen />);
    mockFocused = true;
    rerender(<TableDetailScreen />);
    await waitFor(() => expect(detailCalls()).toHaveLength(2));
  });

  it('is not there while the POS is off', async () => {
    await render();
    expect(screen.queryByTestId('table-order')).toBeNull();
  });
});

describe('Table page: what it does on its own', () => {
  beforeEach(() => {
    mockFlags = on(VENUE_SMART_FLAGS.TABLES, VENUE_SMART_FLAGS.TABLE_QR);
  });
  const switchOf = (key: string) => screen.getByTestId(`table-automation-${key}-switch`);

  it('shows the three switches as they are saved', async () => {
    await render();
    expect(switchOf('send_paid_to_kitchen').props.value).toBe(true);
    expect(switchOf('notify_staff').props.value).toBe(true);
    expect(switchOf('request_cleaning').props.value).toBe(false);
    expect(screen.getByText('Guests can call staff')).toBeTruthy();
  });

  it('saves one switch at once, keeping the table as it is, and shows the new state', async () => {
    const save = jest.fn(() => {
      detail = { ...detail, automations: { ...detail.automations, request_cleaning: true } };
      return { saveVenueTable: { id: 't1' } };
    });
    mockRoutes.set(SaveVenueSmartTableDocument, save);
    await render();
    fireEvent(switchOf('request_cleaning'), 'valueChange', true);
    await waitFor(() => expect(switchOf('request_cleaning').props.value).toBe(true));
    expect(save).toHaveBeenCalledWith({
      input: {
        id: 't1',
        venue_id: 'v1',
        label: 'T1',
        seats: 4,
        area: 'Window',
        floor: 'Ground',
        sort: 3,
        automations: { request_cleaning: true },
      },
    });
  });

  it('says so when a switch did not save, and leaves it as it was', async () => {
    mockRoutes.set(SaveVenueSmartTableDocument, () => {
      throw new Error('');
    });
    await render();
    fireEvent(switchOf('notify_staff'), 'valueChange', false);
    expect(await screen.findByText('That did not save. Try again.')).toBeTruthy();
    expect(switchOf('notify_staff').props.value).toBe(true);
    expect(detailCalls()).toHaveLength(1);
  });

  it('hides them while table QRs are off', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.TABLES);
    await render();
    expect(screen.queryByTestId('table-automations')).toBeNull();
  });
});

const MENU = 'https://duncit.com/venue/v1?selectedtab=menu&table=T1&dl=abc';
const picture = (vars: Record<string, unknown>) => ({
  venueTableQrCode: {
    url: `${MENU}&qr=${detail.qr_token}`,
    qr_data_url: `data:image/png;base64,${String(vars.id)}`,
  },
});
const qrCalls = () =>
  mockRequest.mock.calls.filter(([doc]) => doc === VenueSmartTableQrCodeDocument);

describe('Table page: QR', () => {
  beforeEach(() => {
    mockFlags = on(VENUE_SMART_FLAGS.TABLES, VENUE_SMART_FLAGS.TABLE_QR);
    mockRoutes.set(VenueSmartTableQrCodeDocument, picture);
  });

  it("shows the table's QR picture and code, and shares the menu link once it is ready", async () => {
    let answer: (value: unknown) => void = () => undefined;
    mockRoutes.set(
      VenueSmartTableQrCodeDocument,
      (vars) =>
        new Promise((resolve) => {
          answer = () => resolve(picture(vars));
        }),
    );
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    await render();
    expect(screen.getByTestId('table-qr-code')).toHaveTextContent('tok_aaaaaaaaaaaaaaaa');
    expect(screen.getByTestId('table-qr-picture-loading')).toBeTruthy();
    expect(screen.queryByTestId('table-qr-share')).toBeNull();
    answer(undefined);
    const image = await screen.findByTestId('table-qr-picture');
    expect(image.props.accessibilityLabel).toBe('QR code for T1');
    expect(qrCalls()).toEqual([[VenueSmartTableQrCodeDocument, { id: 't1' }]]);
    fireEvent.press(screen.getByTestId('table-qr-share'));
    await waitFor(() =>
      expect(share).toHaveBeenCalledWith({ message: `T1: ${MENU}&qr=tok_aaaaaaaaaaaaaaaa` }),
    );
    expect(screen.queryByTestId('table-qr-share-error')).toBeNull();
  });

  it("shows the server's reason when there is no picture, and loads it on Retry", async () => {
    mockRoutes.set(VenueSmartTableQrCodeDocument, () => {
      throw new ApiError('Turn on food at this venue first', 400, { code: 'FAILED_PRECONDITION' });
    });
    await render();
    expect(await screen.findByTestId('table-qr-picture-error')).toHaveTextContent(
      'Turn on food at this venue first',
    );
    expect(screen.queryByTestId('table-qr-share')).toBeNull();
    mockRoutes.set(VenueSmartTableQrCodeDocument, picture);
    fireEvent.press(screen.getByTestId('table-qr-picture-retry'));
    expect(await screen.findByTestId('table-qr-picture')).toBeTruthy();
    expect(screen.queryByTestId('table-qr-picture-error')).toBeNull();
  });

  it('falls back to a plain message when the picture fails without one', async () => {
    mockRoutes.set(VenueSmartTableQrCodeDocument, () => {
      throw new Error('');
    });
    await render();
    expect(await screen.findByText('The QR picture did not load.')).toBeTruthy();
  });

  it('says so when sharing fails', async () => {
    jest.spyOn(Share, 'share').mockRejectedValue(new Error(''));
    await render();
    fireEvent.press(await screen.findByTestId('table-qr-share'));
    expect(await screen.findByText('Sharing did not work. Try again.')).toBeTruthy();
  });

  it('makes a new QR only after the warning, and shows the new code', async () => {
    const rotate = jest.fn(() => {
      detail = { ...detail, qr_token: 'tok_bbbbbbbbbbbbbbbb' };
      return { rotateVenueTableQr: { id: 't1', qr_token: detail.qr_token } };
    });
    mockRoutes.set(RotateVenueSmartTableQrDocument, rotate);
    await render();
    fireEvent.press(screen.getByTestId('table-qr-rotate'));
    expect(
      screen.getByText('Stickers already printed for this table will stop working.'),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('table-qr-rotate-confirm-cancel'));
    expect(rotate).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('table-qr-rotate'));
    fireEvent.press(screen.getByTestId('table-qr-rotate-confirm-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('table-qr-code')).toHaveTextContent('tok_bbbbbbbbbbbbbbbb'),
    );
    expect(rotate).toHaveBeenCalledWith({ id: 't1' });
    // The new QR loads its own picture: the old sticker's link is gone.
    await waitFor(() => expect(qrCalls()).toHaveLength(2));
    await waitFor(() => expect(screen.queryByText('Make a new QR?')).toBeNull());
  });

  it('says so when no new QR was made', async () => {
    mockRoutes.set(RotateVenueSmartTableQrDocument, () => {
      throw new Error('');
    });
    await render();
    fireEvent.press(screen.getByTestId('table-qr-rotate'));
    fireEvent.press(screen.getByTestId('table-qr-rotate-confirm-confirm'));
    expect(await screen.findByText('No new QR was made. Try again.')).toBeTruthy();
    expect(screen.getByTestId('table-qr-code')).toHaveTextContent('tok_aaaaaaaaaaaaaaaa');
  });
});
