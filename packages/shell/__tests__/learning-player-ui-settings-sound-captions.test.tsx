/**
 * The Sound and Subtitles settings pages: what each switch, slider and button
 * tells the player to save.
 */
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsAudio from '../src/learning-player/settings/SettingsAudio';
import SettingsCaptions from '../src/learning-player/settings/SettingsCaptions';
import { DEFAULT_AUDIO, EQ_PRESETS } from '../src/learning-player/learningAudio';
import { DEFAULT_CAPTION_STYLE, type CaptionStyle } from '../src/learning-player/learningStyle';
import { makeModel } from './helpers/learningModel';

const FLAGS = [
  ['Voice clarity', 'voice'],
  ['Bass boost', 'bass'],
  ['Treble boost', 'treble'],
  ['Night mode (evens out loud and quiet parts)', 'night'],
  ['Mono', 'mono'],
] as const;

const BLOCKED = "This video's host doesn't allow sound effects, so they are off.";
const UNSUPPORTED = "Your browser can't change the sound, so the volume boost and sound effects are off.";

describe('SettingsAudio', () => {
  it.each(FLAGS)('"%s" starts off and turns %s on, keeping the rest of the sound settings', async (label, flag) => {
    const user = userEvent.setup();
    const audio = { ...DEFAULT_AUDIO, lowCut: 120, highCut: 8000 };
    const { m, model } = makeModel({ prefs: { audio } });
    render(<SettingsAudio m={m} />);

    const toggle = screen.getByLabelText(label);
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    expect(model.update).toHaveBeenCalledTimes(1);
    expect(model.update).toHaveBeenCalledWith({ audio: { ...audio, [flag]: true } });
  });

  it.each(FLAGS)('"%s" shows on when %s is on, and turns it off', async (label, flag) => {
    const user = userEvent.setup();
    const audio = { ...DEFAULT_AUDIO, [flag]: true };
    const { m, model } = makeModel({ prefs: { audio } });
    render(<SettingsAudio m={m} />);

    const toggle = screen.getByLabelText(label);
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(model.update).toHaveBeenCalledWith({ audio: { ...audio, [flag]: false } });
  });

  it('says both cuts are off at their defaults', () => {
    const { m } = makeModel();
    render(<SettingsAudio m={m} />);
    expect(screen.getByText('Cut low rumble: Off')).toBeInTheDocument();
    expect(screen.getByText('Cut high hiss: Off')).toBeInTheDocument();
  });

  it('says the frequency of each cut once it is set', () => {
    const { m } = makeModel({ prefs: { audio: { ...DEFAULT_AUDIO, lowCut: 120, highCut: 8000 } } });
    render(<SettingsAudio m={m} />);
    expect(screen.getByText('Cut low rumble: 120 Hz')).toBeInTheDocument();
    expect(screen.getByText('Cut high hiss: 8000 Hz')).toBeInTheDocument();
  });

  it('counts the high cut as on just below the top of its range, and the low cut as on at its first step', () => {
    const { m } = makeModel({ prefs: { audio: { ...DEFAULT_AUDIO, lowCut: 10, highCut: 15500 } } });
    render(<SettingsAudio m={m} />);
    expect(screen.getByText('Cut low rumble: 10 Hz')).toBeInTheDocument();
    expect(screen.getByText('Cut high hiss: 15500 Hz')).toBeInTheDocument();
  });

  it('sets the low cut from its slider (0 to 400 Hz in steps of 10)', () => {
    const audio = { ...DEFAULT_AUDIO, bass: true };
    const { m, model } = makeModel({ prefs: { audio } });
    render(<SettingsAudio m={m} />);
    const slider = screen.getByRole('slider', { name: 'Cut low rumble' });
    expect(slider).toHaveAttribute('aria-valuemin', '0');
    expect(slider).toHaveAttribute('aria-valuemax', '400');
    expect(slider).toHaveAttribute('step', '10');
    expect(slider).toHaveAttribute('aria-valuenow', '0');

    fireEvent.change(slider, { target: { value: 150 } });
    expect(model.update).toHaveBeenCalledTimes(1);
    expect(model.update).toHaveBeenCalledWith({ audio: { ...audio, lowCut: 150 } });
  });

  it('sets the high cut from its slider (2000 to 16000 Hz in steps of 500)', () => {
    const { m, model } = makeModel();
    render(<SettingsAudio m={m} />);
    const slider = screen.getByRole('slider', { name: 'Cut high hiss' });
    expect(slider).toHaveAttribute('aria-valuemin', '2000');
    expect(slider).toHaveAttribute('aria-valuemax', '16000');
    expect(slider).toHaveAttribute('step', '500');
    expect(slider).toHaveAttribute('aria-valuenow', '16000');

    fireEvent.change(slider, { target: { value: 8000 } });
    expect(model.update).toHaveBeenCalledWith({ audio: { ...DEFAULT_AUDIO, highCut: 8000 } });
  });

  it('carries the equaliser: a band moves, and a preset replaces all five, inside the saved sound settings', async () => {
    const user = userEvent.setup();
    const audio = { ...DEFAULT_AUDIO, night: true };
    const { m, model } = makeModel({ prefs: { audio } });
    render(<SettingsAudio m={m} />);

    fireEvent.change(screen.getByRole('slider', { name: '60 Hz' }), { target: { value: 4 } });
    expect(model.update).toHaveBeenLastCalledWith({ audio: { ...audio, eq: [4, 0, 0, 0, 0] } });

    await user.click(screen.getByRole('combobox', { name: /Equalizer/ }));
    await user.click(screen.getByRole('option', { name: 'Treble' }));
    expect(model.update).toHaveBeenLastCalledWith({ audio: { ...audio, eq: EQ_PRESETS.treble } });
  });

  it('puts all sound settings back to normal with Reset', () => {
    const { m, model } = makeModel({ prefs: { audio: { ...DEFAULT_AUDIO, mono: true, lowCut: 200, highCut: 4000, eq: EQ_PRESETS.bass } } });
    render(<SettingsAudio m={m} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reset sound' }));
    expect(model.update).toHaveBeenCalledTimes(1);
    expect(model.update).toHaveBeenCalledWith({ audio: DEFAULT_AUDIO });
  });

  it('shows no warning and keeps every control usable when the sound can be changed', () => {
    const { m } = makeModel();
    render(<SettingsAudio m={m} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    for (const [label] of FLAGS) expect(screen.getByLabelText(label)).toBeEnabled();
    for (const slider of screen.getAllByRole('slider')) expect(slider).toBeEnabled();
  });

  it.each([
    ['cors', BLOCKED],
    ['unsupported', UNSUPPORTED],
  ] as const)('warns, and turns every sound control off, when the problem is "%s"', (problem, text) => {
    const { m } = makeModel({ audioFx: { problem } });
    render(<SettingsAudio m={m} />);

    expect(screen.getByRole('alert')).toHaveTextContent(text);
    for (const [label] of FLAGS) expect(screen.getByLabelText(label)).toBeDisabled();
    for (const slider of screen.getAllByRole('slider')) expect(slider).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /Equalizer/ })).toHaveAttribute('aria-disabled', 'true');
  });

  it('does not show the other problem\'s words', () => {
    const { m } = makeModel({ audioFx: { problem: 'cors' } });
    render(<SettingsAudio m={m} />);
    expect(screen.queryByText(UNSUPPORTED)).not.toBeInTheDocument();
  });

  it('still lets the viewer reset the sound when the controls are off', () => {
    const { m, model } = makeModel({ audioFx: { problem: 'cors' } });
    render(<SettingsAudio m={m} />);
    const reset = screen.getByRole('button', { name: 'Reset sound' });
    expect(reset).toBeEnabled();
    fireEvent.click(reset);
    expect(model.update).toHaveBeenCalledWith({ audio: DEFAULT_AUDIO });
  });
});

describe('SettingsCaptions', () => {
  const rows = () => within(screen.getByRole('list', { name: 'Subtitles' })).getAllByRole('button');

  it('lists Off and each language the video has, with the chosen one marked', () => {
    const { m } = makeModel({ captions: { available: ['en', 'hi'], choice: 'en' } });
    render(<SettingsCaptions m={m} />);
    expect(rows().map((row) => row.textContent)).toEqual(['Off', 'English', 'हिन्दी']);
    expect(rows().filter((row) => row.getAttribute('aria-current') === 'true').map((row) => row.textContent)).toEqual(['English']);
    expect(screen.queryByText('No subtitles')).not.toBeInTheDocument();
  });

  it('marks Off when the subtitles are off', () => {
    const { m } = makeModel({ captions: { available: ['en'], choice: 'off' } });
    render(<SettingsCaptions m={m} />);
    expect(rows().filter((row) => row.getAttribute('aria-current') === 'true').map((row) => row.textContent)).toEqual(['Off']);
  });

  it.each([
    ['Off', 'off'],
    ['हिन्दी', 'hi'],
    ['English', 'en'],
  ] as const)('choosing "%s" tells the player "%s"', (label, choice) => {
    const { m, model } = makeModel({ captions: { available: ['en', 'hi'], choice: 'en' } });
    render(<SettingsCaptions m={m} />);
    fireEvent.click(within(screen.getByRole('list', { name: 'Subtitles' })).getByRole('button', { name: label }));
    expect(model.chooseCaptions).toHaveBeenCalledTimes(1);
    expect(model.chooseCaptions).toHaveBeenCalledWith(choice);
  });

  it('says there are no subtitles, and offers only Off, when the video has none', () => {
    const { m } = makeModel({ captions: { available: [], choice: 'off' } });
    render(<SettingsCaptions m={m} />);
    expect(screen.getByText('No subtitles')).toBeInTheDocument();
    expect(rows().map((row) => row.textContent)).toEqual(['Off']);
  });

  const GROUPS = [
    ['Size', ['Small', 'Medium', 'Large', 'Extra large'], 'Medium'],
    ['Colour', ['White', 'Yellow', 'Cyan', 'Green'], 'White'],
    ['Background', ['None', 'Dim', 'Solid'], 'Dim'],
    ['Position', ['Bottom', 'Top'], 'Bottom'],
  ] as const;

  it.each(GROUPS)('the %s choices are %j, with the saved one pressed', (name, labels, pressed) => {
    const { m } = makeModel();
    render(<SettingsCaptions m={m} />);
    const buttons = within(screen.getByRole('group', { name })).getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual(labels);
    expect(buttons.filter((button) => button.getAttribute('aria-pressed') === 'true').map((button) => button.textContent)).toEqual([pressed]);
  });

  it.each([
    ['Size', 'Large', { size: 'lg' }],
    ['Colour', 'Cyan', { color: 'cyan' }],
    ['Background', 'Solid', { background: 'solid' }],
    ['Position', 'Top', { position: 'top' }],
  ] as const)('choosing %s "%s" saves it and keeps the other three', (name, label, patch) => {
    const { m, model } = makeModel();
    render(<SettingsCaptions m={m} />);
    fireEvent.click(within(screen.getByRole('group', { name })).getByRole('button', { name: label }));
    expect(model.update).toHaveBeenCalledTimes(1);
    expect(model.update).toHaveBeenCalledWith({ captionStyle: { ...DEFAULT_CAPTION_STYLE, ...patch } });
  });

  it('builds on the saved look, not the default one', () => {
    const style: CaptionStyle = { size: 'xl', color: 'green', background: 'none', position: 'top' };
    const { m, model } = makeModel({ prefs: { captionStyle: style } });
    render(<SettingsCaptions m={m} />);
    fireEvent.click(within(screen.getByRole('group', { name: 'Size' })).getByRole('button', { name: 'Small' }));
    expect(model.update).toHaveBeenCalledWith({ captionStyle: { ...style, size: 'sm' } });
  });

  it('does nothing when the choice already pressed is tapped again', () => {
    const { m, model } = makeModel();
    render(<SettingsCaptions m={m} />);
    fireEvent.click(within(screen.getByRole('group', { name: 'Size' })).getByRole('button', { name: 'Medium' }));
    expect(model.update).not.toHaveBeenCalled();
  });
});
