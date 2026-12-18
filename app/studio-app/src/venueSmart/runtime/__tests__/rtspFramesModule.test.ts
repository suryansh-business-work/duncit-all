/** The JS face of modules/venue-rtsp-frames: which phones may count CCTV cameras. */

type ModuleFile = typeof import('../../../../modules/venue-rtsp-frames');

function loadWith(native: unknown): { file: ModuleFile; asked: jest.Mock } {
  const asked = jest.fn(() => native);
  let file: ModuleFile | undefined;
  jest.isolateModules(() => {
    jest.doMock('expo-modules-core', () => ({
      ...jest.requireActual<object>('expo-modules-core'),
      requireOptionalNativeModule: asked,
    }));
    file = jest.requireActual<ModuleFile>('../../../../modules/venue-rtsp-frames');
  });
  if (!file) throw new Error('module did not load');
  return { file, asked };
}

describe('venue-rtsp-frames', () => {
  it('asks Expo for the VenueRtspFrames native module by name', () => {
    const { asked } = loadWith(null);
    expect(asked).toHaveBeenCalledWith('VenueRtspFrames');
  });

  it('is not there on a phone without the native module (iOS, web)', () => {
    const { file } = loadWith(null);
    expect(file.RtspFrames).toBeNull();
    expect(file.rtspFramesOnThisPhone()).toBeNull();
  });

  it('hands out the module only when it says it can decode streams', () => {
    const android = { isSupported: () => true, maxStreams: 4 };
    expect(loadWith(android).file.rtspFramesOnThisPhone()).toBe(android);
    const refusing = { isSupported: () => false, maxStreams: 4 };
    expect(loadWith(refusing).file.rtspFramesOnThisPhone()).toBeNull();
  });

  it('names the error the module throws past its cap on streams', () => {
    expect(loadWith(null).file.TOO_MANY_STREAMS).toBe('ERR_TOO_MANY_STREAMS');
  });
});
