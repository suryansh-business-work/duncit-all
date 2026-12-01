import type { KeyMap } from '../shared/labels';

/** The choices the server accepts for a video, each with its label. */

export const PRESET_KEY: KeyMap = {
  '720P': 'simulatorStudio.options.preset720',
  '1080P': 'simulatorStudio.options.preset1080',
  '1440P': 'simulatorStudio.options.preset1440',
  '2160P': 'simulatorStudio.options.preset2160',
};

export const ASPECT_KEY: KeyMap = {
  DEVICE: 'simulatorStudio.options.aspectDevice',
  '9:16': 'simulatorStudio.options.aspectPortrait',
  '16:9': 'simulatorStudio.options.aspectLandscape',
  '1:1': 'simulatorStudio.options.aspectSquare',
  '4:5': 'simulatorStudio.options.aspectFourFive',
};

export const FPS_KEY: KeyMap = {
  '24': 'simulatorStudio.options.fps24',
  '30': 'simulatorStudio.options.fps30',
  '60': 'simulatorStudio.options.fps60',
};

export const LANGUAGE_KEY: KeyMap = {
  en: 'simulatorStudio.options.english',
  hi: 'simulatorStudio.options.hindi',
};

/** The choice of a select that leaves the matter open. A select shows no label for an empty value. */
export const NONE = 'NONE';

/** What is sent for a choice: nothing when it was left open. */
export const orNone = (value: string): string => (value === NONE ? '' : value);

export interface Option {
  value: string;
  label: string;
}

/** The options, with the saved value kept among them when it is no longer offered. */
export function withCurrent(options: readonly Option[], value: string): Option[] {
  const known = value === '' || options.some((option) => option.value === value);
  return known ? [...options] : [...options, { value, label: value }];
}
