import { PhoneCameraScreen } from '../../runtime/screens/PhoneCameraScreen';
import { DEVICE_CAMERA_SCREEN } from '../cameraScreen';

// The runtime screen itself is tested in runtime/__tests__; here only which screen the tab shows.
jest.mock('../../runtime/screens/PhoneCameraScreen', () => ({ PhoneCameraScreen: () => null }));

it('shows the camera runtime ("Count with this phone") as a camera device’s Camera tab', () => {
  expect(DEVICE_CAMERA_SCREEN).toBe(PhoneCameraScreen);
});
