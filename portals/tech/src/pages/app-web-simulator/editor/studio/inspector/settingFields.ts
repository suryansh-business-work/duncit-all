import { CAPTION_STYLE_KEY, FPS_KEY, OUTPUT_ASPECT_KEY, OUTPUT_PRESET_KEY } from '../../labels';
import type { BrandSettings, OutputSettings } from '../edits';
import { colorField, hinted, numberField, secondsField, selectField, switchField, wordsField, type Field } from './fields';

/** The video's own settings: its brand, its captions and its size. */

type BrandField = Field<BrandSettings>;
type OnOff = 'watermark' | 'touches' | 'intro' | 'outro' | 'captions';
type Colour = 'color' | 'touches_color';
type Words = 'intro_title' | 'intro_subtitle' | 'outro_title' | 'outro_subtitle';
type Length = 'intro_ms' | 'outro_ms';

const onOff = (key: OnOff, label: string): BrandField => switchField<BrandSettings>(key, label, { read: (item) => item[key], write: (on) => ({ [key]: on }) });

const colour = (key: Colour, label: string): BrandField => colorField<BrandSettings>(key, label, { read: (item) => item[key], write: (value) => ({ [key]: value }) });

const words = (key: Words, label: string, max: number): BrandField => wordsField<BrandSettings>(key, label, { max, read: (item) => item[key], write: (value) => ({ [key]: value }) });

const seconds = (key: Length): BrandField =>
  secondsField<BrandSettings>(key, 'simulatorEditor.field.length', { minMs: 800, maxMs: 8000, read: (item) => item[key], write: (value) => ({ [key]: value }) });

const TITLE_MAX = 80;
const SUBTITLE_MAX = 120;

/** A card's, a style's or a colour's own fields show only while it is on. */
export function brandFields({ intro, outro, touches, captions }: Pick<BrandSettings, 'intro' | 'outro' | 'touches' | 'captions'>): BrandField[] {
  return [
    colour('color', 'simulatorEditor.brand.color'),
    words('intro_title', 'simulatorEditor.brand.introTitle', TITLE_MAX),
    hinted(onOff('watermark', 'simulatorEditor.brand.watermark'), 'simulatorEditor.hint.watermark'),
    onOff('intro', 'simulatorEditor.brand.intro'),
    ...(intro ? [words('intro_subtitle', 'simulatorEditor.brand.introSubtitle', SUBTITLE_MAX), seconds('intro_ms')] : []),
    onOff('outro', 'simulatorEditor.brand.outro'),
    ...(outro ? [words('outro_title', 'simulatorEditor.brand.outroTitle', TITLE_MAX), words('outro_subtitle', 'simulatorEditor.brand.outroSubtitle', SUBTITLE_MAX), seconds('outro_ms')] : []),
    hinted(onOff('touches', 'simulatorEditor.brand.touches'), 'simulatorEditor.hint.touches'),
    ...(touches ? [colour('touches_color', 'simulatorEditor.brand.touchesColor')] : []),
    hinted(onOff('captions', 'simulatorEditor.brand.captions'), 'simulatorEditor.hint.captions'),
    ...(captions
      ? [
          selectField<BrandSettings>('captions_style', 'simulatorEditor.brand.captionsStyle', CAPTION_STYLE_KEY, {
            read: (item) => item.captions_style,
            write: (style) => ({ captions_style: style as BrandSettings['captions_style'] }),
          }),
        ]
      : []),
  ];
}

const SIDE = { min: 320, max: 3840, step: 2 };

export const OUTPUT_FIELDS: readonly Field<OutputSettings>[] = [
  selectField<OutputSettings>('preset', 'simulatorEditor.output.preset', OUTPUT_PRESET_KEY, { read: (item) => item.preset, write: (preset) => ({ preset }) }),
  selectField<OutputSettings>('aspect', 'simulatorEditor.output.aspect', OUTPUT_ASPECT_KEY, { read: (item) => item.aspect, write: (aspect) => ({ aspect }) }),
  numberField<OutputSettings>('width', 'simulatorEditor.output.width', { range: SIDE, read: (item) => item.width, write: (width) => ({ width }) }),
  numberField<OutputSettings>('height', 'simulatorEditor.output.height', { range: SIDE, read: (item) => item.height, write: (height) => ({ height }) }),
  selectField<OutputSettings>('fps', 'simulatorEditor.output.fps', FPS_KEY, { read: (item) => item.fps, write: (fps) => ({ fps }) }),
  colorField<OutputSettings>('background', 'simulatorEditor.output.background', { read: (item) => item.background, write: (background) => ({ background }) }),
];
