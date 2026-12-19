import { io } from 'socket.io-client';

import { getAuthToken } from '@/services/auth-token';
// The member specifier: inside a studio app it is this app's override.
import { openLiveConnection } from '@/venueSmart/live/liveConnection';

import { SESSION } from '../../venueSmart/device/__fixtures__/device';
import { currentDeviceSession } from '../../venueSmart/device/deviceSession.store';
import { connectVenueLan } from '../../venueSmart/live/lanViewer';

jest.mock('socket.io-client', () => ({ io: jest.fn(() => ({ id: 'socket' })) }));
jest.mock('@/services/auth-token', () => ({ getAuthToken: jest.fn() }));
jest.mock('../../venueSmart/device/deviceSession.store', () => ({
  currentDeviceSession: jest.fn(),
}));

const open = jest.mocked(io);
const device = jest.mocked(currentDeviceSession);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getAuthToken).mockResolvedValue('owner-token');
});

describe('watching a camera in Venue Studio', () => {
  it('signs in as the paired device this phone is, and can use the venue’s Wi-Fi', async () => {
    device.mockReturnValue(SESSION.token);
    const opened = await openLiveConnection();
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(
      expect.stringMatching(/\/venue-live$/),
      expect.objectContaining({ auth: { deviceSession: 'sess-1' }, forceNew: true }),
    );
    expect(opened.connectLan).toBe(connectVenueLan);
  });

  it('signs in as the owner otherwise, over the venue’s Wi-Fi all the same', async () => {
    device.mockReturnValue(null);
    const opened = await openLiveConnection();
    expect(open).toHaveBeenCalledWith(
      expect.stringMatching(/\/venue-live$/),
      expect.objectContaining({ auth: { token: 'owner-token' } }),
    );
    expect(opened.connectLan).toBe(connectVenueLan);
  });
});
