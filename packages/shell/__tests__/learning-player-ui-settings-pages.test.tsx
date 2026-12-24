/**
 * The settings pages that tune the picture and the pace: the shared rows and
 * option list, Speed, Picture and the Equalizer.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsRow from '../src/learning-player/settings/SettingsRow';
import SettingsOptionList from '../src/learning-player/settings/SettingsOptionList';
import SettingsSpeed from '../src/learning-player/settings/SettingsSpeed';
import SettingsPicture from '../src/learning-player/settings/SettingsPicture';
import SettingsEqualizer from '../src/learning-player/settings/SettingsEqualizer';
import { EQ_PRESETS, FLAT_EQ, type EqBands } from '../src/learning-player/learningAudio';
import { DEFAULT_PICTURE } from '../src/learning-player/learningStyle';
import { SPEED_PRESETS } from '../src/learning-player/learningSpeed';
import { makeModel } from './helpers/learningModel';

describe('SettingsRow', () => {
  it('is a plain button with its name, its current value and a chevron', () => {
    const onClick = vi.fn();
    const { container } = render(<SettingsRow icon={<span data-testid="row-icon" />} label="Quality" value="Auto (720p)" onClick={onClick} />);

    const row = screen.getByRole('button', { name: /Quality/ });
    expect(row).toHaveTextContent('Auto (720p)');
    expect(row).not.toHaveAttribute('aria-checked');
    expect(screen.getByTestId('row-icon')).toBeInTheDocument();
    expect(container.querySelector('[data-testid="ChevronRightIcon"]')).toBeInTheDocument();
    expect(container.querySelector('input[type="checkbox"]')).not.toBeInTheDocument();

    fireEvent.click(row);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('shows no value line when it has none', () => {
    render(<SettingsRow icon={<span />} label="Speed" onClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Speed' })).toHaveTextContent(/^Speed$/);
  });

  it.each([true, false])('is a switch that reads %s, with no chevron, when it has an on or off state', (checked) => {
    const onClick = vi.fn();
    const { container } = render(<SettingsRow icon={<span />} label="Mini player" value={checked ? 'On' : 'Off'} checked={checked} onClick={onClick} />);

    const row = screen.getByRole('switch', { name: /Mini player/ });
    expect(row).toHaveAttribute('aria-checked', String(checked));
    expect(container.querySelector('input[type="checkbox"]')).toHaveProperty('checked', checked);
    expect(container.querySelector('[data-testid="ChevronRightIcon"]')).not.toBeInTheDocument();

    fireEvent.click(row);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('SettingsOptionList', () => {
  const OPTIONS = [
    { id: 'auto', label: 'Auto', hint: '720p', selected: true },
    { id: 'original', label: 'Original', hint: '50.0 MB' },
    { id: '360p', label: '360p' },
  ];

  it('lists every choice under the list name, with its hint when it has one', () => {
    render(<SettingsOptionList label="Quality" options={OPTIONS} onSelect={vi.fn()} />);
    const list = screen.getByRole('list', { name: 'Quality' });
    const rows = within(list).getAllByRole('button');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Auto720p');
    expect(rows[1]).toHaveTextContent('Original50.0 MB');
    expect(rows[2]).toHaveTextContent(/^360p$/);
  });

  it('marks only the chosen one: aria-current and a tick', () => {
    render(<SettingsOptionList label="Quality" options={OPTIONS} onSelect={vi.fn()} />);
    const [auto, original, p360] = within(screen.getByRole('list', { name: 'Quality' })).getAllByRole('button');
    expect(auto).toHaveAttribute('aria-current', 'true');
    expect(within(auto as HTMLElement).getByTestId('CheckIcon')).toBeInTheDocument();
    for (const other of [original, p360]) {
      expect(other).not.toHaveAttribute('aria-current');
      expect(within(other as HTMLElement).queryByTestId('CheckIcon')).not.toBeInTheDocument();
    }
  });

  it('tells which one was picked, by its id', () => {
    const onSelect = vi.fn();
    render(<SettingsOptionList label="Quality" options={OPTIONS} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: /Original/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('original');
  });

  it('is an empty list when there is nothing to choose', () => {
    render(<SettingsOptionList label="Language" options={[]} onSelect={vi.fn()} />);
    expect(within(screen.getByRole('list', { name: 'Language' })).queryAllByRole('button')).toHaveLength(0);
  });
});

describe('SettingsSpeed', () => {
  const group = () => screen.getByRole('group', { name: 'Speed presets' });
  const slider = () => screen.getByRole('slider', { name: 'Speed' });

  it('says the speed it is at, on the slider and in the heading', () => {
    const { m } = makeModel({ prefs: { rate: 1.5 } });
    const { container } = render(<SettingsSpeed m={m} />);
    expect(container.querySelector('p[aria-live="polite"]')).toHaveTextContent('1.5x');
    expect(slider()).toHaveAttribute('aria-valuenow', '1.5');
    expect(slider()).toHaveAttribute('aria-valuetext', '1.5x');
    expect(slider()).toHaveAttribute('aria-valuemin', '0.25');
    expect(slider()).toHaveAttribute('aria-valuemax', '4');
  });

  it('offers every preset, with only the current speed pressed', () => {
    const { m } = makeModel({ prefs: { rate: 1.5 } });
    render(<SettingsSpeed m={m} />);
    const chips = within(group()).getAllByRole('button');
    expect(chips.map((chip) => chip.textContent)).toEqual(SPEED_PRESETS.map((preset) => `${preset}x`));
    expect(chips.filter((chip) => chip.getAttribute('aria-pressed') === 'true').map((chip) => chip.textContent)).toEqual(['1.5x']);
  });

  it('sets the speed when a preset is tapped', () => {
    const { m, model } = makeModel({ prefs: { rate: 1 } });
    render(<SettingsSpeed m={m} />);
    fireEvent.click(within(group()).getByRole('button', { name: '2.5x' }));
    expect(model.update).toHaveBeenCalledTimes(1);
    expect(model.update).toHaveBeenCalledWith({ rate: 2.5 });
  });

  it('sets the speed from the slider', () => {
    const { m, model } = makeModel({ prefs: { rate: 1.5 } });
    render(<SettingsSpeed m={m} />);
    fireEvent.change(slider(), { target: { value: 3 } });
    expect(model.update).toHaveBeenCalledWith({ rate: 3 });
  });

  it('keeps an odd saved speed on the slider, within its range, and presses no preset for it', () => {
    const { m } = makeModel({ prefs: { rate: 10 } });
    const { container } = render(<SettingsSpeed m={m} />);
    expect(slider()).toHaveAttribute('aria-valuenow', '4');
    expect(container.querySelector('p[aria-live="polite"]')).toHaveTextContent('4x');
    expect(within(group()).queryAllByRole('button').filter((chip) => chip.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
  });

  it('reads a speed that is not a number as normal speed on the slider', () => {
    const { m } = makeModel({ prefs: { rate: Number.NaN } });
    render(<SettingsSpeed m={m} />);
    expect(slider()).toHaveAttribute('aria-valuenow', '1');
  });

  it('turns the natural voice on and off', async () => {
    const user = userEvent.setup();
    const { m, model } = makeModel({ prefs: { preservePitch: true } });
    render(<SettingsSpeed m={m} />);
    const keep = screen.getByLabelText('Keep the voice natural at any speed');
    expect(keep).toBeChecked();
    await user.click(keep);
    expect(model.update).toHaveBeenCalledWith({ preservePitch: false });
  });

  it('turns the natural voice on when it was off', async () => {
    const user = userEvent.setup();
    const { m, model } = makeModel({ prefs: { preservePitch: false } });
    render(<SettingsSpeed m={m} />);
    const keep = screen.getByLabelText('Keep the voice natural at any speed');
    expect(keep).not.toBeChecked();
    await user.click(keep);
    expect(model.update).toHaveBeenCalledWith({ preservePitch: true });
  });
});

describe('SettingsPicture', () => {
  it.each([
    ['Brightness', 50, 150, 'brightness', 120],
    ['Contrast', 50, 150, 'contrast', 70],
    ['Colour', 0, 200, 'saturation', 150],
    ['Zoom', 100, 300, 'zoom', 200],
  ] as const)('has a %s slider from %i to %i that changes only that setting', (name, min, max, key, next) => {
    const onChange = vi.fn();
    render(<SettingsPicture picture={DEFAULT_PICTURE} onChange={onChange} />);
    const slider = screen.getByRole('slider', { name });
    expect(slider).toHaveAttribute('aria-valuemin', String(min));
    expect(slider).toHaveAttribute('aria-valuemax', String(max));
    expect(slider).toHaveAttribute('aria-valuenow', String(DEFAULT_PICTURE[key]));
    expect(screen.getByText(`${name}: ${DEFAULT_PICTURE[key]}%`)).toBeInTheDocument();

    fireEvent.change(slider, { target: { value: next } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_PICTURE, [key]: next });
  });

  it('keeps the other settings when one changes', () => {
    const onChange = vi.fn();
    const picture = { ...DEFAULT_PICTURE, brightness: 80, flipH: true, rotate: 90 as const };
    render(<SettingsPicture picture={picture} onChange={onChange} />);
    fireEvent.change(screen.getByRole('slider', { name: 'Zoom' }), { target: { value: 150 } });
    expect(onChange).toHaveBeenCalledWith({ ...picture, zoom: 150 });
  });

  it.each([
    ['Flip sideways', 'flipH'],
    ['Flip upside down', 'flipV'],
  ] as const)('"%s" is off at first: outlined, not pressed, and turns it on', (name, key) => {
    const onChange = vi.fn();
    render(<SettingsPicture picture={DEFAULT_PICTURE} onChange={onChange} />);
    const button = screen.getByRole('button', { name });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveClass('MuiButton-outlined');
    fireEvent.click(button);
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_PICTURE, [key]: true });
  });

  it.each([
    ['Flip sideways', 'flipH'],
    ['Flip upside down', 'flipV'],
  ] as const)('"%s" shows pressed and filled when on, and turns it off', (name, key) => {
    const onChange = vi.fn();
    const picture = { ...DEFAULT_PICTURE, [key]: true };
    render(<SettingsPicture picture={picture} onChange={onChange} />);
    const button = screen.getByRole('button', { name });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveClass('MuiButton-contained');
    fireEvent.click(button);
    expect(onChange).toHaveBeenCalledWith({ ...picture, [key]: false });
  });

  it.each([
    [0, 90],
    [90, 180],
    [180, 270],
    [270, 0],
  ] as const)('turns a quarter each time: %i degrees goes to %i', (from, to) => {
    const onChange = vi.fn();
    render(<SettingsPicture picture={{ ...DEFAULT_PICTURE, rotate: from }} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: `Rotate (${from} degrees)` }));
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_PICTURE, rotate: to });
  });

  it('puts every setting back to normal with Reset', () => {
    const onChange = vi.fn();
    render(<SettingsPicture picture={{ brightness: 60, contrast: 140, saturation: 20, zoom: 250, flipH: true, flipV: true, rotate: 180 }} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reset picture' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(DEFAULT_PICTURE);
  });
});

describe('SettingsEqualizer', () => {
  const BAND_NAMES = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'];
  const combobox = () => screen.getByRole('combobox', { name: /Equalizer/ });

  it('shows the preset the bands match', () => {
    render(<SettingsEqualizer eq={EQ_PRESETS.bass} disabled={false} onChange={vi.fn()} />);
    expect(combobox()).toHaveTextContent('Bass');
  });

  it('has one slider per band, named by its frequency, with its gain in dB', () => {
    render(<SettingsEqualizer eq={EQ_PRESETS.speech} disabled={false} onChange={vi.fn()} />);
    const sliders = screen.getAllByRole('slider');
    expect(sliders.map((slider) => slider.getAttribute('aria-label'))).toEqual(BAND_NAMES);
    expect(sliders.map((slider) => slider.getAttribute('aria-valuetext'))).toEqual(['-3 dB', '-2 dB', '2 dB', '4 dB', '1 dB']);
    expect(sliders.map((slider) => [slider.getAttribute('aria-valuemin'), slider.getAttribute('aria-valuemax')])).toEqual(Array(5).fill(['-12', '12']));
  });

  it('applies a whole preset when one is picked', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SettingsEqualizer eq={FLAT_EQ} disabled={false} onChange={onChange} />);
    await user.click(combobox());
    const names = within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent);
    expect(names).toEqual(['Flat', 'Speech', 'Bass', 'Treble', 'Warm', 'Bright']);
    await user.click(screen.getByRole('option', { name: 'Bass' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ eq: EQ_PRESETS.bass });
  });

  it('changes one band and keeps the other four', () => {
    const onChange = vi.fn();
    render(<SettingsEqualizer eq={EQ_PRESETS.speech} disabled={false} onChange={onChange} />);
    fireEvent.change(screen.getByRole('slider', { name: '910 Hz' }), { target: { value: 7 } });
    expect(onChange).toHaveBeenCalledTimes(1);
    const { eq } = onChange.mock.calls[0]?.[0] as { eq: EqBands };
    expect(eq).toEqual([-3, -2, 7, 4, 1]);
  });

  it('calls a hand-moved set of bands Custom, which cannot be picked again', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const moved: EqBands = [1, 0, 0, 0, 0];
    render(<SettingsEqualizer eq={moved} disabled={false} onChange={onChange} />);
    expect(combobox()).toHaveTextContent('Custom');

    await user.click(combobox());
    const custom = screen.getByRole('option', { name: 'Custom' });
    expect(custom).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(custom);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not list Custom while the bands are a preset', async () => {
    const user = userEvent.setup();
    render(<SettingsEqualizer eq={FLAT_EQ} disabled={false} onChange={vi.fn()} />);
    await user.click(combobox());
    expect(screen.queryByRole('option', { name: 'Custom' })).not.toBeInTheDocument();
  });

  it('turns the preset and every band off when sound effects are unavailable', () => {
    render(<SettingsEqualizer eq={FLAT_EQ} disabled onChange={vi.fn()} />);
    expect(combobox()).toHaveAttribute('aria-disabled', 'true');
    for (const slider of screen.getAllByRole('slider')) expect(slider).toBeDisabled();
  });

  it('leaves everything usable when it is not disabled', () => {
    render(<SettingsEqualizer eq={FLAT_EQ} disabled={false} onChange={vi.fn()} />);
    expect(combobox()).not.toHaveAttribute('aria-disabled', 'true');
    for (const slider of screen.getAllByRole('slider')) expect(slider).toBeEnabled();
  });
});
