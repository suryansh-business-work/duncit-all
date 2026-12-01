import { containBox, isUpscaled, videoSize } from '../../recordings/simulatorShape';

const phone = { width: 390, height: 844 };

describe('videoSize', () => {
  it.each([
    ['720P', '9:16', { width: 720, height: 1280 }],
    ['1080P', '9:16', { width: 1080, height: 1920 }],
    ['1080P', '16:9', { width: 1920, height: 1080 }],
    ['1440P', '1:1', { width: 1440, height: 1440 }],
    ['1080P', '4:5', { width: 1080, height: 1350 }],
    ['2160P', '16:9', { width: 3840, height: 2160 }],
  ] as const)('makes %s %s', (preset, aspect, size) => {
    expect(videoSize(preset, aspect, phone)).toEqual(size);
  });

  it('keeps the shape of the device, in even numbers', () => {
    expect(videoSize('1080P', 'DEVICE', phone)).toEqual({ width: 1080, height: 2338 });
    expect(videoSize('1080P', 'DEVICE', { width: 1440, height: 900 })).toEqual({ width: 1728, height: 1080 });
  });

  it('never goes over 3840 on the long side', () => {
    expect(videoSize('2160P', 'DEVICE', phone)).toEqual({ width: 1774, height: 3840 });
  });

  it('takes a custom size at both ends of what is allowed', () => {
    expect(videoSize('720P', 'CUSTOM', phone, { width: 320, height: 3840 })).toEqual({ width: 320, height: 3840 });
  });

  it.each([[{ width: 318, height: 600 }], [{ width: 3842, height: 600 }], [{ width: 601, height: 600 }], [{ width: 600.5, height: 600 }], [{ width: 600 }], [{ height: 600 }], [null], [undefined]])(
    'refuses the custom size %p',
    (custom) => {
      expect(() => videoSize('720P', 'CUSTOM', phone, custom)).toThrow('even numbers from 320 to 3840');
    }
  );
});

describe('containBox', () => {
  it('fills a frame of its own shape', () => {
    expect(containBox({ width: 540, height: 960 }, { width: 1080, height: 1920 })).toEqual({ left: 0, top: 0, width: 1, height: 1 });
  });

  it('leaves bars beside a tall picture and above a wide one', () => {
    expect(containBox({ width: 500, height: 1000 }, { width: 1000, height: 1000 })).toEqual({ left: 0.25, top: 0, width: 0.5, height: 1 });
    expect(containBox({ width: 1000, height: 500 }, { width: 1000, height: 1000 })).toEqual({ left: 0, top: 0.25, width: 1, height: 0.5 });
  });
});

describe('isUpscaled', () => {
  it('says when a file has more pixels than were painted', () => {
    expect(isUpscaled({ width: 1080, height: 1920 }, { width: 390, height: 844 })).toBe(true);
    expect(isUpscaled({ width: 1080, height: 1920 }, { width: 1170, height: 2532 })).toBe(false);
  });

  it('allows for rounding to even numbers, and judges a letterboxed file by its picture', () => {
    expect(isUpscaled({ width: 1010, height: 1010 }, { width: 1000, height: 1000 })).toBe(false);
    expect(isUpscaled({ width: 2000, height: 1000 }, { width: 1000, height: 1000 })).toBe(false);
  });
});
