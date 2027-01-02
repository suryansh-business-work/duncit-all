import { requireOptionalNativeModule } from 'expo';

import { config } from '@/constants/config';
import { liveActivityStartToken } from '@/services/live-activity';

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn() }));

const mockModule = requireOptionalNativeModule as jest.Mock;

describe('liveActivityStartToken', () => {
  beforeEach(() => jest.clearAllMocks());

  it('answers with the token and tells the native side where to report card tokens', async () => {
    const startToken = jest.fn().mockResolvedValue('start-1');
    mockModule.mockReturnValue({ startToken });

    await expect(liveActivityStartToken()).resolves.toBe('start-1');

    expect(mockModule).toHaveBeenCalledWith('RequestCountdown');
    expect(startToken).toHaveBeenCalledWith(`${config.apiUrl}/graphql`);
  });

  it('is null where there is no native module (Android, web, older builds)', async () => {
    mockModule.mockReturnValue(null);
    await expect(liveActivityStartToken()).resolves.toBeNull();
  });

  it('is null when the native side fails, so the phone still registers', async () => {
    mockModule.mockReturnValue({ startToken: jest.fn().mockRejectedValue(new Error('no')) });
    await expect(liveActivityStartToken()).resolves.toBeNull();
  });
});
