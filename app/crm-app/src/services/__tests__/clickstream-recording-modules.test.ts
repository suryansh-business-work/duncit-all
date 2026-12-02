/** The optional native modules: used when the build has them; a build without them never records. */
type Control = typeof import('../clickstream/recordingControl');

const mockCaptureRef = jest.fn(async () => 'BASE64');
const mockBatteryLevel = jest.fn(async () => 0.42);

const loadControl = (): Control => {
  let control: Control | undefined;
  jest.isolateModules(() => {
    control = jest.requireActual<Control>('../clickstream/recordingControl');
  });
  if (!control) throw new Error('recordingControl did not load');
  return control;
};

describe('with the capture and battery modules', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.doMock('react-native-view-shot', () => ({ captureRef: mockCaptureRef }));
    jest.doMock('expo-battery', () => ({ getBatteryLevelAsync: mockBatteryLevel }));
  });

  it('captures the root view as a small JPEG once a root is set', async () => {
    const control = loadControl();
    await expect(control.captureRoot(200, 400)).resolves.toBeNull();
    const root = { tag: 'root' };
    control.setRecordingRoot(root);
    await expect(control.captureRoot(200, 400)).resolves.toBe('BASE64');
    expect(mockCaptureRef).toHaveBeenCalledWith(root, {
      format: 'jpg',
      quality: 0.5,
      result: 'base64',
      width: 200,
      height: 400,
    });
  });

  it('reads the battery in percent, and null when the level is unknown or unreadable', async () => {
    const control = loadControl();
    await expect(control.batteryPercent()).resolves.toBe(42);
    mockBatteryLevel.mockResolvedValueOnce(-1);
    await expect(control.batteryPercent()).resolves.toBeNull();
    mockBatteryLevel.mockRejectedValueOnce(new Error('no battery'));
    await expect(control.batteryPercent()).resolves.toBeNull();
  });
});

describe('on a build without them', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.doMock('react-native-view-shot', () => {
      throw new Error("TurboModuleRegistry.getEnforcing(...): 'RNViewShot' could not be found");
    });
    jest.doMock('expo-battery', () => {
      throw new Error("Cannot find native module 'ExpoBattery'");
    });
  });

  it('never captures and reads no battery, and never crashes', async () => {
    const control = loadControl();
    control.setRecordingRoot({});
    await expect(control.captureRoot(10, 10)).resolves.toBeNull();
    // Looked for once: the second call does not try again.
    await expect(control.captureRoot(10, 10)).resolves.toBeNull();
    await expect(control.batteryPercent()).resolves.toBeNull();
  });
});
