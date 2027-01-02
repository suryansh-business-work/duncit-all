import { act, screen, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import {
  VenueDeviceRole,
  VenuePrinterType,
  type VsPosRegisterFragment,
} from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { VenueSmartDevicesDocument } from '../../devices/queries';
import { OpeningChecks } from '../OpeningChecks';
import { REGISTER, serveFrom } from '../__fixtures__/pos';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
let mockFlags: { key: string; enabled: boolean }[];
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));

const device = (id: string, role: VenueDeviceRole, online: boolean) => ({
  id,
  name: id,
  role,
  online,
  last_seen_at: null,
});
const devices = (kitchenOnline: boolean) => ({
  venueDevices: {
    management: [
      device('k', VenueDeviceRole.Kitchen, kitchenOnline),
      device('r', VenueDeviceRole.Register, true),
    ],
    local_ai: [device('c', VenueDeviceRole.Camera, false)],
  },
});
const SET_UP = {
  ...REGISTER,
  settings: {
    ...REGISTER.settings,
    receipt_printer: { type: VenuePrinterType.Bluetooth, width: 80, name: 'Epson' },
  },
};

let answers: Map<unknown, unknown>;
let warn: jest.SpyInstance;

beforeEach(() => {
  mockRequest.mockReset();
  answers = new Map<unknown, unknown>([[VenueSmartDevicesDocument, devices(true)]]);
  mockRequest.mockImplementation(serveFrom(answers));
  mockFlags = [{ key: VENUE_SMART_FLAGS.DEVICES, enabled: true }];
  warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

afterEach(() => warn.mockRestore());

const show = async (register: VsPosRegisterFragment = SET_UP) => {
  renderWithProviders(<OpeningChecks venueId="v1" register={register} />);
  await act(async () => undefined);
};

/** A check's words: its name, then how it is. */
const check = (key: string, ...words: string[]) => {
  const row = within(screen.getByTestId(`pos-open-check-${key}`));
  words.forEach((word) => expect(row.getByText(word)).toBeTruthy());
};

describe('Before the till opens', () => {
  it('says the kitchen screen, counter device and printer are ready', async () => {
    await show();
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartDevicesDocument,
      { venue_id: 'v1' },
      { auth: true },
    );
    check('kitchen', 'Kitchen screen', 'Online');
    check('counter', 'Counter device', 'Online');
    check('printer', 'Receipt printer', 'Epson · Set up');
    expect(screen.queryByTestId('pos-open-checks-note')).toBeNull();
    // Rows are parted by a hairline, none above the first.
    expect(screen.getByTestId('pos-open-check-kitchen')).toHaveStyle({ borderTopWidth: 0 });
    expect(screen.getByTestId('pos-open-check-printer')).toHaveStyle({ borderTopWidth: 1 });
  });

  it('says the till can still open when something is offline', async () => {
    answers.set(VenueSmartDevicesDocument, devices(false));
    await show();
    check('kitchen', 'Kitchen screen', 'Offline');
    expect(screen.getByTestId('pos-open-checks-note')).toHaveTextContent(
      'You can still open the till.',
    );
  });

  it('asks nothing about devices while they are switched off, and shows nothing with nothing to check', async () => {
    mockFlags = [];
    await show(REGISTER);
    expect(mockRequest).not.toHaveBeenCalled();
    expect(screen.queryByTestId('pos-open-checks')).toBeNull();
  });

  it('still lists the printer when the devices did not load', async () => {
    answers.set(VenueSmartDevicesDocument, new Error('offline'));
    await show();
    expect(screen.queryByTestId('pos-open-check-kitchen')).toBeNull();
    expect(screen.getByTestId('pos-open-check-printer')).toBeTruthy();
    expect(warn).toHaveBeenCalledWith('venue-smart-pos', 'openChecks', expect.anything());
  });
});
