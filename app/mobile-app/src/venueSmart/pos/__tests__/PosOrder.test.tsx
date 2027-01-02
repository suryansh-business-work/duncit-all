import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { Dimensions } from 'react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { VenuePosOrderType } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { VsPosCreateBillDocument, VsPosUpdateLinesDocument } from '../mutations';
import { PosOrderScreen } from '../PosOrderScreen';
import {
  VsPosBillDocument,
  VsPosMenuDocument,
  VsPosRegistersDocument,
  VsPosStaffDocument,
} from '../queries';
import {
  BILL,
  CHAI,
  EXTRAS,
  LATTE,
  MENU,
  opIdsOf,
  REGISTER,
  refusal,
  serveFrom,
  STAFF,
} from '../__fixtures__/pos';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false, error: null }),
}));
const mockNav = {
  navigate: jest.fn(),
  replace: jest.fn(),
  goBack: jest.fn(),
  canGoBack: () => true,
};
let mockParams: object;
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockParams }),
  useIsFocused: () => true,
}));
let mockUuid = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `op-${++mockUuid}` }));

let answers: Map<unknown, unknown>;
let warn: jest.SpyInstance;
const NEW_BILL = { registerId: 'reg1', type: VenuePosOrderType.DineIn, tableId: 't1', guests: 4 };

beforeEach(() => {
  mockRequest.mockReset();
  answers = new Map<unknown, unknown>([[VsPosMenuDocument, MENU]]);
  mockRequest.mockImplementation(serveFrom(answers));
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
  mockFlags = [{ key: VENUE_SMART_FLAGS.POS, enabled: true }];
  mockParams = NEW_BILL;
  Object.values(mockNav).forEach(
    (fn) => typeof fn === 'function' && 'mockClear' in fn && fn.mockClear(),
  );
});

afterEach(() => {
  warn.mockRestore();
  jest.restoreAllMocks();
});

const sent = (doc: unknown) =>
  mockRequest.mock.calls.filter(([call]) => call === doc).map(([, vars]) => vars);
const review = () => screen.getByTestId('pos-order-review');

describe('Ringing up: the menu', () => {
  it('says when the menu did not load or POS is switched off', async () => {
    answers.set(VsPosMenuDocument, new Error('offline'));
    const view = renderWithProviders(<PosOrderScreen />);
    expect(await screen.findByTestId('pos-menu-failed')).toBeTruthy();
    expect(screen.getByText('New bill')).toBeTruthy();
    answers.set(VsPosMenuDocument, refusal('FEATURE_DISABLED'));
    view.unmount();
    renderWithProviders(<PosOrderScreen />);
    expect(await screen.findByText('This is switched off')).toBeTruthy();
  });

  it('says the menu is empty and keeps Review shut', async () => {
    answers.set(VsPosMenuDocument, { venuePosMenu: { ...MENU.venuePosMenu, dishes: [] } });
    renderWithProviders(<PosOrderScreen />);
    expect(await screen.findByTestId('pos-menu-empty')).toBeTruthy();
    expect(review().props['aria-disabled']).toBe(true);
  });

  it('taps a plain dish straight onto the bill, and the same dish onto its line', async () => {
    renderWithProviders(<PosOrderScreen />);
    fireEvent.press(await screen.findByLabelText('Add Masala chai, ₹60'));
    expect(screen.getByTestId('pos-menu-d1-count')).toHaveTextContent('1 added');
    expect(review()).toHaveTextContent('Review bill · 1 items · ₹63');
    fireEvent.press(screen.getByTestId('pos-menu-d1'));
    expect(screen.getByTestId('pos-menu-d1-count')).toHaveTextContent('2 added');
    expect(within(screen.getByTestId('pos-cart-new-1')).getByText('₹120')).toBeTruthy();
  });

  it('shows a dish photo, and a plain mark once it no longer loads', async () => {
    const photo = { ...CHAI, image_url: 'https://cdn.test/chai.jpg' };
    answers.set(VsPosMenuDocument, {
      venuePosMenu: { ...MENU.venuePosMenu, dishes: [photo, LATTE] },
    });
    renderWithProviders(<PosOrderScreen />);
    const image = await screen.findByTestId('pos-menu-d1-photo', { includeHiddenElements: true });
    expect(image.props.source).toEqual({ uri: 'https://cdn.test/chai.jpg' });
    expect(screen.queryByTestId('pos-menu-d2-photo', { includeHiddenElements: true })).toBeNull();
    fireEvent(image, 'error');
    expect(screen.queryByTestId('pos-menu-d1-photo', { includeHiddenElements: true })).toBeNull();
  });

  it('adds a dish by its barcode when this till scans', async () => {
    const till = { ...REGISTER, settings: { ...REGISTER.settings, barcode_scanner: true } };
    answers.set(VsPosRegistersDocument, { venueRegisters: [till] });
    answers.set(VsPosMenuDocument, {
      venuePosMenu: { ...MENU.venuePosMenu, dishes: [{ ...CHAI, barcode: '111' }] },
    });
    renderWithProviders(<PosOrderScreen />);
    fireEvent.changeText(await screen.findByTestId('field-code'), '111');
    await act(async () => fireEvent.press(screen.getByTestId('pos-barcode-add')));
    expect(screen.getByTestId('pos-menu-d1-count')).toHaveTextContent('1 added');
  });

  it('cannot add a sold-out dish', async () => {
    renderWithProviders(<PosOrderScreen />);
    const roll = await screen.findByLabelText('Paneer roll, sold out');
    expect(roll.props['aria-disabled']).toBe(true);
    fireEvent.press(roll);
    expect(screen.queryByTestId('pos-cart')).toBeNull();
  });

  it('narrows the menu by search and by section', async () => {
    renderWithProviders(<PosOrderScreen />);
    fireEvent.changeText(await screen.findByTestId('pos-menu-search'), ' LAT ');
    expect(screen.getByTestId('pos-menu-d2')).toBeTruthy();
    expect(screen.queryByTestId('pos-menu-d1')).toBeNull();
    fireEvent.changeText(screen.getByTestId('pos-menu-search'), 'pizza');
    expect(screen.getByTestId('pos-menu-none')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('pos-menu-search'), '');
    fireEvent.press(screen.getByTestId('pos-menu-category-Food'));
    expect(screen.getByTestId('pos-menu-d3')).toBeTruthy();
    expect(screen.queryByTestId('pos-menu-d2')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-menu-category-'));
    expect(screen.getByTestId('pos-menu-d2')).toBeTruthy();
  });

  it('shows no section chips when the menu has one section', async () => {
    answers.set(VsPosMenuDocument, {
      venuePosMenu: { ...MENU.venuePosMenu, dishes: [CHAI] },
    });
    renderWithProviders(<PosOrderScreen />);
    await screen.findByTestId('pos-menu-d1');
    expect(screen.queryByTestId('pos-menu-category')).toBeNull();
  });
});

describe('Ringing up on a tablet', () => {
  const wide = (width: number) =>
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 1024, scale: 2, fontScale: 1 });

  it('keeps the bill in view beside the menu, from a hint to what was tapped', async () => {
    wide(768);
    renderWithProviders(<PosOrderScreen />);
    expect(await screen.findByTestId('pos-two-pane')).toBeTruthy();
    expect(screen.getByTestId('pos-cart-empty')).toHaveTextContent('Tap a dish to add it here.');
    expect(review().props['aria-disabled']).toBe(true);
    fireEvent.press(screen.getByTestId('pos-menu-d1'));
    expect(screen.queryByTestId('pos-cart-empty')).toBeNull();
    expect(within(screen.getByTestId('pos-cart')).getByText('Masala chai')).toBeTruthy();
    expect(review()).toHaveTextContent('Review bill · 1 items · ₹63');
  });

  it('stays one column on a phone', async () => {
    wide(767);
    renderWithProviders(<PosOrderScreen />);
    expect(await screen.findByTestId('pos-menu-d1')).toBeTruthy();
    expect(screen.queryByTestId('pos-two-pane')).toBeNull();
    expect(screen.queryByTestId('pos-cart-empty')).toBeNull();
  });
});

describe('Ringing up: customising a dish', () => {
  it('needs the required choice, then adds the dish as picked', async () => {
    renderWithProviders(<PosOrderScreen />);
    fireEvent.press(await screen.findByTestId('pos-menu-d2'));
    expect(screen.getByText('Milk (choose one)')).toBeTruthy();
    expect(screen.getByTestId('pos-dish-size-Regular').props['aria-checked']).toBe(true);
    await act(async () => fireEvent.press(screen.getByTestId('pos-dish-add')));
    expect(screen.getByTestId('pos-dish-group-0-error')).toHaveTextContent('Choose Milk');

    fireEvent.press(screen.getByTestId('pos-dish-size-Large'));
    await act(async () => fireEvent.press(screen.getByTestId('pos-dish-group-0-Oat')));
    expect(screen.queryByTestId('pos-dish-group-0-error')).toBeNull();
    fireEvent.press(screen.getByTestId('pos-dish-group-1-Vanilla'));
    fireEvent.press(screen.getByTestId('pos-dish-group-1-Extra shot'));
    fireEvent.press(screen.getByTestId('pos-dish-group-1-Vanilla'));
    expect(screen.getByTestId('pos-dish-group-1-Vanilla').props['aria-checked']).toBe(false);
    expect(screen.getByText('Oat +₹40')).toBeTruthy();
    expect(screen.getByText('Dairy')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('field-note'), ' extra hot ');
    fireEvent.press(screen.getByTestId('pos-dish-qty-more'));
    expect(screen.getByTestId('pos-dish-add')).toHaveTextContent('Add · ₹500');
    await act(async () => fireEvent.press(screen.getByTestId('pos-dish-add')));

    expect(screen.queryByTestId('pos-dish')).toBeNull();
    const line = screen.getByTestId('pos-cart-new-1');
    expect(within(line).getByText('Large · Oat · Extra shot · extra hot')).toBeTruthy();
    expect(within(line).getByText('₹500')).toBeTruthy();
    expect(screen.getByTestId('pos-menu-d2-count')).toHaveTextContent('2 added');
  });

  it('shows no size choice for a dish that has none', async () => {
    const toast = { ...LATTE, id: 'd4', name: 'Toast', sizes: [], modifier_groups: [EXTRAS] };
    answers.set(VsPosMenuDocument, { venuePosMenu: { ...MENU.venuePosMenu, dishes: [toast] } });
    renderWithProviders(<PosOrderScreen />);
    fireEvent.press(await screen.findByTestId('pos-menu-d4'));
    expect(screen.queryByTestId('pos-dish-size')).toBeNull();
    expect(screen.getByText('Extras')).toBeTruthy();
    expect(screen.getByTestId('pos-dish-add')).toHaveTextContent('Add · ₹150');
  });

  it('keeps the quantity at one or more, and closes without adding', async () => {
    renderWithProviders(<PosOrderScreen />);
    fireEvent.press(await screen.findByTestId('pos-menu-d2'));
    expect(screen.getByTestId('pos-dish-qty-less').props['aria-disabled']).toBe(true);
    // The dish's price under its name, and the stepper spread across the sheet.
    expect(within(screen.getByTestId('pos-dish')).getByText('₹150')).toBeTruthy();
    expect(screen.getByTestId('pos-dish-qty')).toHaveStyle({ justifyContent: 'space-between' });
    fireEvent.press(screen.getByTestId('pos-dish-close'));
    expect(screen.queryByTestId('pos-dish')).toBeNull();
    expect(screen.queryByTestId('pos-cart')).toBeNull();
  });
});

describe('Ringing up: saving the bill', () => {
  const ringChai = async () => {
    fireEvent.press(await screen.findByTestId('pos-menu-d1'));
  };

  it('takes a line off with minus at one', async () => {
    renderWithProviders(<PosOrderScreen />);
    await ringChai();
    fireEvent.press(screen.getByTestId('pos-cart-new-1-qty-more'));
    fireEvent.press(screen.getByTestId('pos-cart-new-1-qty-less'));
    fireEvent.press(screen.getByLabelText('One less Masala chai'));
    expect(screen.queryByTestId('pos-cart')).toBeNull();
    expect(review().props['aria-disabled']).toBe(true);
  });

  it('opens a new bill with what was picked, then shows the bill', async () => {
    answers.set(VsPosCreateBillDocument, { createVenuePosOrder: { id: 'o9' } });
    renderWithProviders(<PosOrderScreen />);
    await ringChai();
    await act(async () => fireEvent.press(review()));
    expect(sent(VsPosCreateBillDocument)).toEqual([
      {
        input: {
          venue_id: 'v1',
          register_id: 'reg1',
          client_op_id: expect.any(String),
          type: 'DINE_IN',
          table_id: 't1',
          guests: 4,
          lines: [{ dish_id: 'd1', size: null, modifiers: [], note: null, qty: 1 }],
        },
      },
    ]);
    expect(mockNav.replace).toHaveBeenCalledWith('VenueSmartPosBill', { orderId: 'o9' });
  });

  it('shows the refusal and retries the same bill with the same op id', async () => {
    mockParams = { registerId: 'reg1', type: VenuePosOrderType.Takeaway };
    answers.set(
      VsPosCreateBillDocument,
      refusal('POS_DISH_UNAVAILABLE', 'Masala chai just sold out.'),
    );
    renderWithProviders(<PosOrderScreen />);
    await ringChai();
    await act(async () => fireEvent.press(review()));
    expect(screen.getByTestId('pos-order-error')).toHaveTextContent('Masala chai just sold out.');
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'saveBill', {
      code: 'POS_DISH_UNAVAILABLE',
      action: 'create',
    });
    await act(async () => fireEvent.press(review()));
    const calls = sent(VsPosCreateBillDocument) as { input: { table_id: string | null } }[];
    expect(calls.map((call) => call.input.table_id)).toEqual([null, null]);
    expect(new Set(opIdsOf(calls)).size).toBe(1);
    expect(mockNav.replace).not.toHaveBeenCalled();
  });
});

describe('Ringing up: more on an open bill', () => {
  beforeEach(() => {
    mockParams = { ...NEW_BILL, orderId: 'o1' };
    answers.set(VsPosBillDocument, { venuePosOrder: BILL });
  });

  it('says when the bill did not load', async () => {
    answers.set(VsPosBillDocument, new Error('offline'));
    renderWithProviders(<PosOrderScreen />);
    expect(await screen.findByTestId('pos-order-bill-failed')).toBeTruthy();
    expect(screen.getByText('Add items')).toBeTruthy();
  });

  it('starts from the lines not yet sent, and saves the change against the bill version', async () => {
    answers.set(VsPosUpdateLinesDocument, { updateVenuePosOrderLines: BILL });
    renderWithProviders(<PosOrderScreen />);
    expect(await screen.findByTestId('pos-cart-sent')).toHaveTextContent(
      '1 items already went to the kitchen.',
    );
    expect(
      within(screen.getByTestId('pos-cart-l2')).getByText('Large · Oat · No sugar'),
    ).toBeTruthy();
    await act(async () => fireEvent.press(review()));
    expect(sent(VsPosUpdateLinesDocument)).toEqual([
      {
        input: {
          order_id: 'o1',
          client_op_id: expect.any(String),
          expected_version: 3,
          lines: [
            {
              line_id: 'l2',
              dish_id: 'd2',
              size: 'Large',
              modifiers: [{ group: 'Milk', option: 'Oat' }],
              note: 'No sugar',
              qty: 1,
            },
          ],
          approval: null,
        },
      },
    ]);
    expect(mockNav.goBack).toHaveBeenCalled();
  });

  it('asks a manager for their PIN when the server wants one, then saves with the same op id', async () => {
    answers.set(VsPosUpdateLinesDocument, refusal('POS_APPROVAL_REQUIRED'));
    answers.set(VsPosStaffDocument, STAFF);
    renderWithProviders(<PosOrderScreen />);
    fireEvent.press(await screen.findByTestId('pos-cart-l2-qty-less'));
    expect(review().props['aria-disabled']).toBe(false);
    await act(async () => fireEvent.press(review()));
    expect(await screen.findByTestId('pos-approval-person-st1')).toBeTruthy();
    expect(screen.queryByTestId('pos-approval-person-st2')).toBeNull();
    answers.set(VsPosUpdateLinesDocument, { updateVenuePosOrderLines: BILL });
    fireEvent.press(screen.getByTestId('pos-approval-person-st1'));
    fireEvent.changeText(screen.getByTestId('field-pin'), '4321');
    await act(async () => fireEvent.press(screen.getByTestId('pos-approval-submit')));
    const calls = sent(VsPosUpdateLinesDocument) as {
      input: { client_op_id: string; lines: unknown[]; approval: unknown };
    }[];
    expect(calls.map((call) => call.input.approval)).toEqual([
      null,
      { staff_id: 'st1', pin: '4321' },
    ]);
    expect(calls.map((call) => call.input.lines.length)).toEqual([0, 0]);
    expect(new Set(opIdsOf(calls)).size).toBe(1);
    expect(mockNav.goBack).toHaveBeenCalled();
  });
});
