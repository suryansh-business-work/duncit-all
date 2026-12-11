import {
  brandFolders,
  brandOfPhone,
  DEFAULT_RECORDING_SOURCE,
  GOOGLE_DIALER,
  inRecorderFolder,
  isPrivateRecorder,
  parseRecordingSource,
  pickerStart,
  sourceBrand,
} from '../recordingSource';

/** Where the phone's call recordings are looked for: Automatic, a make picked by hand, or a picked folder. */

const samsung = { manufacturer: 'samsung', dialerPackage: 'com.samsung.android.dialer' };

describe('the saved choice', () => {
  it.each([
    [null, DEFAULT_RECORDING_SOURCE],
    ['', DEFAULT_RECORDING_SOURCE],
    ['{broken', DEFAULT_RECORDING_SOURCE],
    ['{"mode":"BRAND","brand":"NOKIA"}', DEFAULT_RECORDING_SOURCE],
    ['{"mode":"FOLDER","uri":""}', DEFAULT_RECORDING_SOURCE],
    ['{"mode":"BRAND","brand":"VIVO"}', { mode: 'BRAND', brand: 'VIVO' }],
    [
      '{"mode":"FOLDER","uri":"content://t/1","label":"Recorder"}',
      { mode: 'FOLDER', uri: 'content://t/1', label: 'Recorder' },
    ],
    [
      '{"mode":"FOLDER","uri":"content://t/1","label":7}',
      { mode: 'FOLDER', uri: 'content://t/1', label: '' },
    ],
  ])('%p reads as %p', (raw, expected) => {
    expect(parseRecordingSource(raw)).toEqual(expected);
  });
});

describe('the make Automatic assumes', () => {
  it.each([
    ['samsung', 'SAMSUNG'],
    [' Xiaomi ', 'XIAOMI'],
    ['POCO', 'XIAOMI'],
    ['realme', 'OPPO'],
    ['OnePlus', 'OPPO'],
    ['iQOO', 'VIVO'],
    ['motorola', 'GOOGLE'],
    ['Lava', null],
  ])('a %p phone is %p', (manufacturer, brand) => {
    expect(brandOfPhone({ manufacturer, dialerPackage: '' })).toBe(brand);
  });

  it('a phone of any make running the Google Phone app keeps its recordings private', () => {
    expect(brandOfPhone({ manufacturer: 'Xiaomi', dialerPackage: GOOGLE_DIALER })).toBe('GOOGLE');
    expect(isPrivateRecorder('GOOGLE')).toBe(true);
    expect(isPrivateRecorder('SAMSUNG')).toBe(false);
    expect(isPrivateRecorder(null)).toBe(false);
  });

  it('works on a build that does not report the dialer package', () => {
    expect(brandOfPhone({ manufacturer: 'samsung' })).toBe('SAMSUNG');
  });
});

describe('which folders count', () => {
  it('a make picked by hand wins over the phone’s own; a picked folder has none; no phone, none', () => {
    expect(sourceBrand({ mode: 'BRAND', brand: 'VIVO' }, samsung)).toBe('VIVO');
    expect(sourceBrand({ mode: 'AUTO' }, samsung)).toBe('SAMSUNG');
    expect(sourceBrand({ mode: 'FOLDER', uri: 'u', label: 'l' }, samsung)).toBeNull();
    expect(sourceBrand({ mode: 'AUTO' }, null)).toBeNull();
  });

  it('lists each make’s recorder folders, and none for Google Phone or an unknown make', () => {
    expect(brandFolders('SAMSUNG')).toContain('Recordings/Call/');
    expect(brandFolders('GOOGLE')).toEqual([]);
    expect(brandFolders(null)).toEqual([]);
  });

  it('opens the folder picker in the make’s first recorder folder', () => {
    expect(pickerStart('SAMSUNG')).toBe('Recordings/Call');
    expect(pickerStart('GOOGLE')).toBeNull();
    expect(pickerStart(null)).toBeNull();
  });

  it('a file belongs to a recorder folder, or a folder below it, whatever the letter case', () => {
    const folders = brandFolders('XIAOMI');
    expect(inRecorderFolder({ relativePath: 'MIUI/sound_recorder/call_rec/' }, folders)).toBe(true);
    expect(inRecorderFolder({ relativePath: 'miui/Sound_Recorder/call_rec/2026/' }, folders)).toBe(
      true,
    );
    expect(inRecorderFolder({ relativePath: 'Music/' }, folders)).toBe(false);
    expect(inRecorderFolder({ relativePath: 'Recordings/Call/' }, [])).toBe(false);
  });
});
