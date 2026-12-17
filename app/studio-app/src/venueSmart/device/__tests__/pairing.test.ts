import { ApiError } from '@/utils/errors';

import {
  UnknownDeviceRoleError,
  acceptPairing,
  declinePairing,
  pairingErrorKey,
  pairingFormSchema,
  previewPairing,
} from '../pairing';
import {
  VenueDeviceAcceptPairingDocument,
  VenueDeviceDeclinePairingDocument,
  VenueDevicePairingPreviewDocument,
} from '../queries';
import { JOINED, PREVIEW } from '../__fixtures__/device';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));

beforeEach(() => mockRequest.mockReset());

describe('the pairing code form', () => {
  const schema = pairingFormSchema('Type all 6 digits');

  it('takes exactly six digits', () => {
    expect(schema.safeParse({ code: '123456' }).success).toBe(true);
  });

  it.each(['12345', '1234567', '12a456', ''])('refuses %p with the plain rule', (code) => {
    const parsed = schema.safeParse({ code });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe('Type all 6 digits');
  });
});

describe('pairing calls', () => {
  it('previews what the code joins, without signing in', async () => {
    mockRequest.mockResolvedValue({ previewVenuePairing: PREVIEW });
    await expect(previewPairing('123456')).resolves.toEqual(PREVIEW);
    expect(mockRequest).toHaveBeenCalledWith(VenueDevicePairingPreviewDocument, { code: '123456' });
  });

  it('joins with this phone and answers the session to keep', async () => {
    mockRequest.mockResolvedValue({ acceptVenuePairing: JOINED });
    await expect(acceptPairing('123456', PREVIEW)).resolves.toEqual({
      token: 'sess-1',
      expiresAt: '2027-06-01T00:00:00.000Z',
      deviceId: 'd1',
      deviceName: 'Counter tablet',
      role: 'REGISTER',
      venueId: 'v1',
      venueName: 'Blue Cup Cafe',
    });
    expect(mockRequest).toHaveBeenCalledWith(VenueDeviceAcceptPairingDocument, {
      code: '123456',
      device: expect.objectContaining({ platform: expect.any(String) }),
    });
  });

  it('refuses a job this build does not know', async () => {
    mockRequest.mockResolvedValue({
      acceptVenuePairing: { ...JOINED, device: { ...JOINED.device, role: 'CHEF' } },
    });
    await expect(acceptPairing('123456', PREVIEW)).rejects.toBeInstanceOf(UnknownDeviceRoleError);
  });

  it('declines the code', async () => {
    mockRequest.mockResolvedValue({ declineVenuePairing: true });
    await declinePairing('123456');
    expect(mockRequest).toHaveBeenCalledWith(VenueDeviceDeclinePairingDocument, { code: '123456' });
  });
});

describe('pairingErrorKey', () => {
  it.each([
    ['VENUE_PAIRING_CODE_INVALID', 'venueSmart.device.pair.invalid'],
    ['VENUE_PAIRING_LOCKED', 'venueSmart.device.pair.locked'],
    ['INTERNAL_SERVER_ERROR', 'venueSmart.device.pair.failed'],
  ])('words %s plainly', (code, key) => {
    expect(pairingErrorKey(new ApiError('x', 400, { code }))).toBe(key);
  });

  it('treats a lost connection as a failed try', () => {
    expect(pairingErrorKey(new ApiError('Network error.'))).toBe('venueSmart.device.pair.failed');
  });
});
