import { act, renderHook } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { VenueFootfallDirection } from '@/generated/graphql/graphql';

import { DOOR } from '../__fixtures__/camera';
import { RuntimeCameraDocument } from '../queries';
import { CAMERA_CHECK_MS, useRuntimeCamera } from '../useRuntimeCameras';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));

const answer = (camera: unknown) => mockRequest.mockResolvedValue({ venueCameraSource: camera });
const nextCheck = () => act(async () => jest.advanceTimersByTimeAsync(CAMERA_CHECK_MS));

beforeEach(() => {
  jest.useFakeTimers();
  mockRequest.mockReset();
});
afterEach(() => jest.useRealTimers());

async function running() {
  answer(DOOR);
  const hook = renderHook(() => useRuntimeCamera(DOOR.id, 'sess-1'));
  await act(async () => jest.advanceTimersByTimeAsync(0));
  expect(hook.result.current.data).toEqual(DOOR);
  return hook;
}

describe('a running camera follows its set-up', () => {
  it('reads the camera as the paired device, and leaves it alone while nothing changed', async () => {
    const { result } = await running();
    const before = result.current.data;
    answer({ ...DOOR });
    await nextCheck();
    expect(mockRequest).toHaveBeenCalledTimes(2);
    expect(mockRequest).toHaveBeenLastCalledWith(RuntimeCameraDocument, {
      id: DOOR.id,
      deviceSession: 'sess-1',
    });
    // The very same object: counting does not start again.
    expect(result.current.data).toBe(before);
  });

  it('picks up a line the owner moved, without being opened again', async () => {
    const { result } = await running();
    const moved = {
      ...DOOR,
      counting_line: { ...DOOR.counting_line, in_direction: VenueFootfallDirection.Out },
    };
    answer(moved);
    await nextCheck();
    expect(result.current.data).toEqual(moved);
  });

  it('runs on as it is when a check fails, and checks again later', async () => {
    const error = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    const { result } = await running();
    mockRequest.mockRejectedValueOnce(new Error('offline'));
    await nextCheck();
    expect(error).toHaveBeenCalled();
    expect(result.current.data).toEqual(DOOR);
    expect(result.current.failed).toBe(false);
    answer({ ...DOOR, name: 'Back door' });
    await nextCheck();
    expect(result.current.data?.name).toBe('Back door');
  });

  it('stops checking once the screen is closed', async () => {
    const { unmount } = await running();
    unmount();
    await nextCheck();
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });
});
