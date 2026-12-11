import type { CallingDiagnostics, RecordingFile } from 'crm-telephony';

/**
 * Where this phone's call recordings are looked for (Settings › Calling &
 * recording › Recording source). Pure: the recording queue and the settings
 * card read it, the tests check it.
 *
 * - AUTO (the default): the phone's own make decides which recorder folders count.
 * - BRAND: the person says which make's recorder this is (a phone sold under
 *   one name with another make's software, or AUTO guessed wrong).
 * - FOLDER: a third-party recorder app's folder, picked with Android's folder
 *   picker; it is read even when the media index hides it (.nomedia).
 */

export const RECORDER_BRANDS = ['SAMSUNG', 'XIAOMI', 'OPPO', 'VIVO', 'GOOGLE'] as const;
export type RecorderBrand = (typeof RECORDER_BRANDS)[number];

export type RecordingSource =
  | { mode: 'AUTO' }
  | { mode: 'BRAND'; brand: RecorderBrand }
  | { mode: 'FOLDER'; uri: string; label: string };

export const DEFAULT_RECORDING_SOURCE: RecordingSource = { mode: 'AUTO' };

/**
 * The folders (in shared storage) each make's built-in recorder saves call
 * recordings into. GOOGLE is the Google Phone app (Pixel, Motorola, Nothing,
 * and many newer Xiaomi, Realme and OnePlus phones): it keeps recordings
 * inside its own app storage, where no other app can read them.
 */
const BRAND_FOLDERS: Record<RecorderBrand, readonly string[]> = {
  SAMSUNG: ['Recordings/Call/', 'Call/'],
  XIAOMI: ['MIUI/sound_recorder/call_rec/', 'Recordings/call_rec/'],
  OPPO: ['Music/Recordings/Call Recordings/', 'Recordings/Call Recordings/', 'Record/PhoneRecord/'],
  VIVO: ['Recordings/Record/Call/', 'Record/Call/'],
  GOOGLE: [],
};

/** Android's Build.MANUFACTURER, lower-cased, to the make whose recorder it ships. */
const MAKERS: Record<string, RecorderBrand> = {
  samsung: 'SAMSUNG',
  xiaomi: 'XIAOMI',
  redmi: 'XIAOMI',
  poco: 'XIAOMI',
  oppo: 'OPPO',
  realme: 'OPPO',
  oneplus: 'OPPO',
  vivo: 'VIVO',
  iqoo: 'VIVO',
  google: 'GOOGLE',
  motorola: 'GOOGLE',
  nothing: 'GOOGLE',
};

/** The Google Phone app: whatever the make, its recordings cannot be read. */
export const GOOGLE_DIALER = 'com.google.android.dialer';

const isBrand = (value: unknown): value is RecorderBrand =>
  typeof value === 'string' && (RECORDER_BRANDS as readonly string[]).includes(value);

/** What was stored, or AUTO for anything missing or broken. */
export function parseRecordingSource(raw: string | null): RecordingSource {
  if (!raw) return DEFAULT_RECORDING_SOURCE;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (value.mode === 'BRAND' && isBrand(value.brand))
      return { mode: 'BRAND', brand: value.brand };
    if (value.mode === 'FOLDER' && typeof value.uri === 'string' && value.uri) {
      return {
        mode: 'FOLDER',
        uri: value.uri,
        label: typeof value.label === 'string' ? value.label : '',
      };
    }
  } catch {
    // A broken value falls back to AUTO below.
  }
  return DEFAULT_RECORDING_SOURCE;
}

/** The make AUTO assumes for this phone; null for one it does not know. */
export function brandOfPhone(
  phone: Pick<CallingDiagnostics, 'manufacturer' | 'dialerPackage'>,
): RecorderBrand | null {
  if (phone.dialerPackage === GOOGLE_DIALER) return 'GOOGLE';
  return MAKERS[phone.manufacturer.trim().toLowerCase()] ?? null;
}

/** The make whose folders count: the one picked, or the phone's own under AUTO; none for a picked folder. */
export function sourceBrand(
  source: RecordingSource,
  phone: Pick<CallingDiagnostics, 'manufacturer' | 'dialerPackage'> | null,
): RecorderBrand | null {
  if (source.mode === 'BRAND') return source.brand;
  if (source.mode === 'FOLDER' || !phone) return null;
  return brandOfPhone(phone);
}

export const brandFolders = (brand: RecorderBrand | null): readonly string[] =>
  brand ? BRAND_FOLDERS[brand] : [];

/** Where the folder picker opens for this make: its first recorder folder. */
export const pickerStart = (brand: RecorderBrand | null): string | null =>
  brandFolders(brand)[0]?.replace(/\/$/, '') ?? null;

/** Whether the file sits in one of these recorder folders (or below one). */
export function inRecorderFolder(
  file: Pick<RecordingFile, 'relativePath'>,
  folders: readonly string[],
): boolean {
  const path = file.relativePath.toLowerCase();
  return folders.some((folder) => path.startsWith(folder.toLowerCase()));
}

/** A make whose recorder keeps its files private: only the call line (Vobiz) can record there. */
export const isPrivateRecorder = (brand: RecorderBrand | null): boolean => brand === 'GOOGLE';
