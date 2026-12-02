import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ColorModeChoice, ColorThemeSwatches } from '../src/appearance';

const THEMES = [
  { id: 'violet', color: '#693bba' },
  { id: 'ocean', color: '#2478cc' },
  { id: 'emerald', color: '#27865a' },
];

describe('ColorThemeSwatches (single choice)', () => {
  it('is a radio group naming every theme, with the chosen one checked', () => {
    render(<ColorThemeSwatches themes={THEMES} value="ocean" onChange={() => undefined} />);
    expect(screen.getByRole('radiogroup', { name: 'Colour theme' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Violet' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: 'Ocean' })).toHaveAttribute('aria-checked', 'true');
    // The name shows under the swatch, so the choice never rests on colour alone.
    expect(screen.getByText('Emerald')).toBeInTheDocument();
  });

  it('answers the clicked id', () => {
    const onChange = vi.fn();
    render(<ColorThemeSwatches themes={THEMES} value="violet" onChange={onChange} />);
    fireEvent.click(screen.getByTestId('color-theme-emerald'));
    expect(onChange).toHaveBeenCalledWith('emerald');
  });

  it('takes a custom group label and test id prefix, and can be disabled', () => {
    const onChange = vi.fn();
    render(
      <ColorThemeSwatches themes={THEMES} value="violet" onChange={onChange} label="Default theme" testIdPrefix="x" disabled />,
    );
    expect(screen.getByRole('radiogroup', { name: 'Default theme' })).toBeInTheDocument();
    expect(screen.getByTestId('x-ocean')).toBeDisabled();
  });

  it('shows an id the bundle has no name for as the id itself', () => {
    render(<ColorThemeSwatches themes={[{ id: 'nova', color: '#000000' }]} value="nova" onChange={() => undefined} />);
    expect(screen.getByRole('radio', { name: 'nova' })).toBeInTheDocument();
  });
});

describe('ColorThemeSwatches (multiple)', () => {
  it('is a group of checkboxes and toggles one theme at a time, in catalogue order', () => {
    const onChange = vi.fn();
    render(<ColorThemeSwatches multiple themes={THEMES} value={['emerald']} onChange={onChange} />);
    expect(screen.getByRole('group', { name: 'Colour theme' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Violet' }));
    expect(onChange).toHaveBeenLastCalledWith(['violet', 'emerald']);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Emerald' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('keeps a locked theme checked and unclickable', () => {
    const onChange = vi.fn();
    render(<ColorThemeSwatches multiple themes={THEMES} value={['violet']} locked={['violet']} onChange={onChange} />);
    const locked = screen.getByRole('checkbox', { name: 'Violet' });
    expect(locked).toHaveAttribute('aria-checked', 'true');
    expect(locked).toBeDisabled();
    fireEvent.click(locked);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('ColorModeChoice', () => {
  it('labels Light, Dark and System and marks the current one', () => {
    render(<ColorModeChoice value="dark" onChange={() => undefined} />);
    expect(screen.getByRole('group', { name: 'Mode' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'System' })).toBeInTheDocument();
  });

  it('answers a new mode and ignores a second click on the current one', () => {
    const onChange = vi.fn();
    render(<ColorModeChoice value="dark" onChange={onChange} testIdPrefix="m" />);
    fireEvent.click(screen.getByTestId('m-system'));
    expect(onChange).toHaveBeenCalledWith('system');
    fireEvent.click(screen.getByTestId('m-dark'));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('shows the mode but refuses changes while disabled, under a custom label', () => {
    render(<ColorModeChoice value="light" onChange={() => undefined} disabled label="Default mode" />);
    expect(screen.getByRole('group', { name: 'Default mode' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Light' })).toBeDisabled();
  });
});
