import { renderHook } from '@testing-library/react-native';

import { useLanCameraDiscovery } from '../useLanCameraDiscovery';

describe('useLanCameraDiscovery without the native camera runtime', () => {
  it('says this phone cannot search or check, finds nothing and checks nothing', async () => {
    const { result } = renderHook(() => useLanCameraDiscovery());
    expect(result.current.supported).toBe(false);
    expect(result.current.searching).toBe(false);
    await expect(result.current.search()).resolves.toBeUndefined();
    expect(result.current.cameras).toEqual([]);
    await expect(
      result.current.checkStream({ host: '192.168.1.20', port: 554, path: '/stream1' }),
    ).resolves.toBe('UNSUPPORTED');
  });
});
