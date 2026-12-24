/**
 * The settings pages that pick one thing from a list (Quality, Language, Sleep
 * timer, Repeat a section) and the first page that sums everything up.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { SettingsLanguage, SettingsLoop, SettingsQuality, SettingsSleep } from '../src/learning-player/settings/SettingsChoices';
import SettingsMain from '../src/learning-player/settings/SettingsMain';
import type { SettingsView } from '../src/learning-player/settings/settingsViews';
import { DEFAULT_AUDIO, EQ_PRESETS } from '../src/learning-player/learningAudio';
import { DEFAULT_PICTURE, type PictureSettings } from '../src/learning-player/learningStyle';
import { EN_VARIANT, HI_VARIANT, makeModel, ORIGINAL_SOURCE, P360_SOURCE } from './helpers/learningModel';

const listRows = (name: string) => within(screen.getByRole('list', { name })).getAllByRole('button');
const selectedTexts = (name: string) => listRows(name).filter((row) => row.getAttribute('aria-current') === 'true').map((row) => row.textContent);
const press = (name: string, label: string | RegExp) => fireEvent.click(within(screen.getByRole('list', { name })).getByRole('button', { name: label }));

describe('SettingsQuality', () => {
  it('offers Auto, the original and each copy, with sizes where they are known', () => {
    const { m } = makeModel();
    render(<SettingsQuality m={m} />);
    expect(listRows('Quality').map((row) => row.textContent)).toEqual(['Auto720p', 'Original50.0 MB', '720p10.0 MB', '360p']);
  });

  it('marks Auto, and says what it picked, while the viewer has not chosen', () => {
    const { m } = makeModel();
    render(<SettingsQuality m={m} />);
    expect(selectedTexts('Quality')).toEqual(['Auto720p']);
  });

  it('says Auto picked the original when no smaller copy fits', () => {
    const { m } = makeModel({ source: { source: { option: ORIGINAL_SOURCE, auto: true } } });
    render(<SettingsQuality m={m} />);
    expect(selectedTexts('Quality')).toEqual(['AutoOriginal']);
  });

  it('marks the copy the viewer chose, and gives Auto no hint then', () => {
    const { m } = makeModel({ prefs: { quality: '360p' }, source: { source: { option: P360_SOURCE, auto: false } } });
    render(<SettingsQuality m={m} />);
    expect(selectedTexts('Quality')).toEqual(['360p']);
    expect(listRows('Quality')[0]).toHaveTextContent(/^Auto$/);
  });

  it('marks the original when it is the file being played by choice', () => {
    const { m } = makeModel({ prefs: { quality: 'original' }, source: { source: { option: ORIGINAL_SOURCE, auto: false } } });
    render(<SettingsQuality m={m} />);
    expect(selectedTexts('Quality')).toEqual(['Original50.0 MB']);
  });

  it('falls back to Auto when the saved quality is a copy this video does not have', () => {
    const { m } = makeModel({ prefs: { quality: '1080p' } });
    render(<SettingsQuality m={m} />);
    expect(selectedTexts('Quality')).toEqual(['Auto720p']);
  });

  it.each([
    ['Auto', 'auto'],
    ['Original', 'original'],
    ['720p', '720p'],
    ['360p', '360p'],
  ])('choosing "%s" tells the player "%s"', (label, quality) => {
    const { m, model } = makeModel();
    render(<SettingsQuality m={m} />);
    press('Quality', new RegExp(`^${label}`));
    expect(model.source.chooseQuality).toHaveBeenCalledTimes(1);
    expect(model.source.chooseQuality).toHaveBeenCalledWith(quality);
  });
});

describe('SettingsLanguage', () => {
  it('lists each recording by its language, with the one playing marked', () => {
    const { m } = makeModel();
    render(<SettingsLanguage m={m} />);
    expect(listRows('Language').map((row) => row.textContent)).toEqual(['English', 'Hindi']);
    expect(selectedTexts('Language')).toEqual(['English']);
  });

  it('marks Hindi when that is the recording playing', () => {
    const { m } = makeModel({ source: { variant: HI_VARIANT } });
    render(<SettingsLanguage m={m} />);
    expect(selectedTexts('Language')).toEqual(['Hindi']);
  });

  it('switches to the language picked', () => {
    const { m, model } = makeModel();
    render(<SettingsLanguage m={m} />);
    press('Language', 'Hindi');
    expect(model.source.chooseLanguage).toHaveBeenCalledTimes(1);
    expect(model.source.chooseLanguage).toHaveBeenCalledWith('hi');
  });
});

describe('SettingsSleep', () => {
  it('offers Off, six lengths and the end of the video, in that order', () => {
    const { m } = makeModel();
    render(<SettingsSleep m={m} />);
    expect(listRows('Sleep timer').map((row) => row.textContent)).toEqual([
      'Off',
      '5 minutes',
      '10 minutes',
      '15 minutes',
      '30 minutes',
      '45 minutes',
      '60 minutes',
      'At the end of this video',
    ]);
    expect(selectedTexts('Sleep timer')).toEqual(['Off']);
  });

  it('counts down the time left beside a running timer', () => {
    const { m } = makeModel({ sleep: { mode: 15, remainingSec: 600 } });
    render(<SettingsSleep m={m} />);
    expect(selectedTexts('Sleep timer')).toEqual(['15 minutes10:00']);
    expect(listRows('Sleep timer').filter((row) => row.textContent?.includes(':'))).toHaveLength(1);
  });

  it('gives no time left when the timer is set to the end of the video', () => {
    const { m } = makeModel({ sleep: { mode: 'end', remainingSec: 600 } });
    render(<SettingsSleep m={m} />);
    expect(selectedTexts('Sleep timer')).toEqual(['At the end of this video']);
  });

  it.each([
    ['Off', 'off'],
    ['30 minutes', 30],
    ['At the end of this video', 'end'],
  ] as const)('choosing "%s" starts the timer as %j', (label, mode) => {
    const { m, model } = makeModel();
    render(<SettingsSleep m={m} />);
    press('Sleep timer', label);
    expect(model.sleep.choose).toHaveBeenCalledTimes(1);
    expect(model.sleep.choose).toHaveBeenCalledWith(mode);
  });
});

describe('SettingsLoop', () => {
  it.each([
    [{ a: null, b: null }, 'Not set'],
    [{ a: 10, b: null }, '0:10 to ...'],
    [{ a: 10, b: 70 }, '0:10 to 1:10'],
  ])('says where the repeat is: %j', (loop, text) => {
    const { m } = makeModel({ loop: { loop } });
    render(<SettingsLoop m={m} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('offers to set the start and the end at the time the video is at, and to stop', () => {
    const { m } = makeModel({ video: { position: 83 } });
    render(<SettingsLoop m={m} />);
    expect(listRows('Repeat a section').map((row) => row.textContent)).toEqual(['Set the start1:23', 'Set the end1:23', 'Stop repeating']);
  });

  it.each([
    ['Set the start', 'setPoint', 'a'],
    ['Set the end', 'setPoint', 'b'],
  ] as const)('"%s" sets point "%s"', (label, call, point) => {
    const { m, model } = makeModel();
    render(<SettingsLoop m={m} />);
    press('Repeat a section', new RegExp(`^${label}`));
    expect(model.loop[call]).toHaveBeenCalledTimes(1);
    expect(model.loop[call]).toHaveBeenCalledWith(point);
    expect(model.loop.clear).not.toHaveBeenCalled();
  });

  it('"Stop repeating" clears the repeat and sets no point', () => {
    const { m, model } = makeModel({ loop: { loop: { a: 10, b: 70 } } });
    render(<SettingsLoop m={m} />);
    press('Repeat a section', 'Stop repeating');
    expect(model.loop.clear).toHaveBeenCalledTimes(1);
    expect(model.loop.setPoint).not.toHaveBeenCalled();
  });
});

describe('SettingsMain', () => {
  const mount = (over: Parameters<typeof makeModel>[0] = {}, picture: PictureSettings = DEFAULT_PICTURE) => {
    const made = makeModel(over);
    const onView = vi.fn<(view: SettingsView) => void>();
    const onAction = vi.fn<(run: () => void) => void>();
    render(<SettingsMain m={made.m} onView={onView} onAction={onAction} picture={picture} />);
    return { ...made, onView, onAction };
  };
  const row = (label: string) => {
    const found = screen.getByText(label).closest<HTMLElement>('.MuiListItemButton-root');
    if (!found) throw new Error(`no settings row called ${label}`);
    return found;
  };
  /** What a row says under its name. */
  const valueOf = (label: string) => (row(label).textContent ?? '').slice(label.length);

  it('lists the settings in order, under the name Settings', () => {
    mount();
    const list = screen.getByRole('list', { name: 'Settings' });
    expect(Array.from(list.querySelectorAll('.MuiListItemText-primary')).map((label) => label.textContent)).toEqual([
      'Speed',
      'Quality',
      'Language',
      'Subtitles',
      'Sound',
      'Picture',
      'Repeat a section',
      'Sleep timer',
      'Play the next video automatically',
      'Mini player',
      'Playback details',
      'Save a picture of this frame',
      'Picture in picture',
      'Transcript',
      'Keyboard shortcuts',
    ]);
  });

  it.each([
    ['Speed', {}, '1x'],
    ['Speed', { prefs: { rate: 1.5 } }, '1.5x'],
    ['Quality', {}, 'Auto (720p)'],
    ['Quality', { source: { source: { option: ORIGINAL_SOURCE, auto: true } } }, 'Auto (Original)'],
    ['Quality', { source: { source: { option: P360_SOURCE, auto: false } } }, '360p'],
    ['Language', {}, 'English'],
    ['Language', { source: { variant: HI_VARIANT } }, 'Hindi'],
    ['Subtitles', { captions: { choice: 'en' } }, 'English'],
    ['Subtitles', { captions: { choice: 'hi' } }, 'हिन्दी'],
    ['Subtitles', { captions: { choice: 'off' } }, 'Off'],
    ['Sound', {}, 'Off'],
    ['Sound', { prefs: { audio: { ...DEFAULT_AUDIO, mono: true } } }, 'On'],
    ['Sound', { prefs: { audio: { ...DEFAULT_AUDIO, eq: EQ_PRESETS.bass } } }, 'On'],
    ['Sound', { prefs: { volume: 2 } }, 'On'],
    ['Repeat a section', {}, 'Off'],
    ['Repeat a section', { loop: { loop: { a: 10, b: null } } }, '0:10 - ...'],
    ['Repeat a section', { loop: { loop: { a: 10, b: 70 } } }, '0:10 - 1:10'],
    ['Sleep timer', {}, 'Off'],
    ['Sleep timer', { sleep: { mode: 15 } }, '15 minutes'],
    ['Sleep timer', { sleep: { mode: 'end' } }, 'At the end of this video'],
  ] as const)('%s given %j reads "%s"', (label, over, value) => {
    mount(over as Parameters<typeof makeModel>[0]);
    expect(valueOf(label)).toBe(value);
  });

  it('reads the picture row from the picture it is given', () => {
    mount({}, { ...DEFAULT_PICTURE, zoom: 150 });
    expect(valueOf('Picture')).toBe('On');
  });

  it('reads the picture row Off when the picture is normal', () => {
    mount();
    expect(valueOf('Picture')).toBe('Off');
  });

  it('leaves the Language row out when the video has one language only', () => {
    mount({ source: { variants: [EN_VARIANT] } });
    expect(screen.queryByText('Language')).not.toBeInTheDocument();
  });

  it.each([
    ['Speed', 'speed'],
    ['Quality', 'quality'],
    ['Language', 'language'],
    ['Subtitles', 'captions'],
    ['Sound', 'audio'],
    ['Picture', 'picture'],
    ['Repeat a section', 'loop'],
    ['Sleep timer', 'sleep'],
  ] as const)('"%s" opens the %s page', (label, view) => {
    const { onView, onAction } = mount();
    fireEvent.click(row(label));
    expect(onView).toHaveBeenCalledTimes(1);
    expect(onView).toHaveBeenCalledWith(view);
    expect(onAction).not.toHaveBeenCalled();
  });

  it.each([
    ['Play the next video automatically', 'autoplayNext', true],
    ['Mini player', 'miniPlayer', true],
  ] as const)('"%s" is a switch that reads on, and turns %s off', (label, key, value) => {
    const { model } = mount();
    expect(row(label)).toHaveAttribute('role', 'switch');
    expect(row(label)).toHaveAttribute('aria-checked', String(value));
    fireEvent.click(row(label));
    expect(model.update).toHaveBeenCalledTimes(1);
    expect(model.update).toHaveBeenCalledWith({ [key]: !value });
  });

  it.each([
    ['Play the next video automatically', 'autoplayNext'],
    ['Mini player', 'miniPlayer'],
  ] as const)('"%s" turns %s back on when it was off', (label, key) => {
    const { model } = mount({ prefs: { [key]: false } });
    expect(row(label)).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(row(label));
    expect(model.update).toHaveBeenCalledWith({ [key]: true });
  });

  it.each([
    ['Playback details', 'stats'],
    ['Transcript', 'transcript'],
  ] as const)('"%s" shows or hides the %s panel', (label, panel) => {
    const { model } = mount();
    expect(row(label)).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(row(label));
    expect(model.togglePanel).toHaveBeenCalledTimes(1);
    expect(model.togglePanel).toHaveBeenCalledWith(panel);
  });

  it('shows a panel that is open as on', () => {
    mount({ panels: { stats: true, transcript: true } });
    expect(row('Playback details')).toHaveAttribute('aria-checked', 'true');
    expect(row('Transcript')).toHaveAttribute('aria-checked', 'true');
  });

  it.each([
    ['Save a picture of this frame', 'snapshot'],
    ['Picture in picture', 'togglePip'],
    ['Keyboard shortcuts', 'toggleHelp'],
  ] as const)('"%s" hands %s to the menu to run and close', (label, command) => {
    const { model, onAction, onView } = mount();
    fireEvent.click(row(label));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith(model.commands[command]);
    expect(model.commands[command]).not.toHaveBeenCalled();
    expect(onView).not.toHaveBeenCalled();
  });

  it('leaves Picture in picture out where the browser has none', () => {
    mount({ display: { pipSupported: false } });
    expect(screen.queryByText('Picture in picture')).not.toBeInTheDocument();
    expect(screen.getByText('Save a picture of this frame')).toBeInTheDocument();
  });
});
