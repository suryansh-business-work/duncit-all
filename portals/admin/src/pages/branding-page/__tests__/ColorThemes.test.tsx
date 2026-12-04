import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ColorThemesSection, HostCardSection } from '../color-themes';
import type { BrandingFormState } from '../queries';
import { FormHarness } from './form-harness';

vi.mock('../../../components/MediaPickerField', async () => ({
  default: (await import('./form-harness')).MediaPickerFieldStub,
}));

const lastForm = (onForm: ReturnType<typeof vi.fn>) => onForm.mock.lastCall?.[0] as BrandingFormState;

const mount = (onForm: ReturnType<typeof vi.fn>, initial?: Partial<BrandingFormState>) =>
  render(
    <FormHarness onForm={onForm} initial={initial}>
      {(form, setForm) => <ColorThemesSection form={form} setForm={setForm} />}
    </FormHarness>,
  );

const offered = () => screen.getByRole('group', { name: 'Themes members can choose' });

describe('ColorThemesSection', () => {
  it('opens on violet, dark, with every theme offered and violet locked on', () => {
    mount(vi.fn());
    expect(screen.getByTestId('branding-default-theme-violet')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('branding-default-mode-dark')).toHaveAttribute('aria-pressed', 'true');
    expect(offered().querySelectorAll('[aria-checked="true"]')).toHaveLength(9);
    expect(screen.getByTestId('branding-offered-theme-violet')).toBeDisabled();
  });

  it('saves a new default theme and mode as the server enum', () => {
    const onForm = vi.fn();
    mount(onForm);
    fireEvent.click(screen.getByTestId('branding-default-theme-ocean'));
    expect(lastForm(onForm).default_color_theme).toBe('ocean');
    fireEvent.click(screen.getByTestId('branding-default-mode-system'));
    expect(lastForm(onForm).default_color_mode).toBe('SYSTEM');
  });

  it('turning one theme off stores the rest; turning it back on stores [] for "every theme"', () => {
    const onForm = vi.fn();
    mount(onForm);
    fireEvent.click(screen.getByTestId('branding-offered-theme-berry'));
    expect(lastForm(onForm).enabled_color_themes).toEqual([
      'violet', 'duncitRed', 'coral', 'saffron', 'emerald', 'teal', 'ocean', 'indigo',
    ]);
    fireEvent.click(screen.getByTestId('branding-offered-theme-berry'));
    expect(lastForm(onForm).enabled_color_themes).toEqual([]);
  });

  it('always keeps the default theme in a narrowed list', () => {
    const onForm = vi.fn();
    mount(onForm, { default_color_theme: 'teal', enabled_color_themes: ['teal', 'ocean'] });
    expect(screen.getByTestId('branding-offered-theme-teal')).toBeDisabled();
    fireEvent.click(screen.getByTestId('branding-offered-theme-ocean'));
    expect(lastForm(onForm).enabled_color_themes).toEqual(['teal']);
  });

  it('adds a newly chosen default to a narrowed list, and leaves an "every theme" list alone', () => {
    const onForm = vi.fn();
    mount(onForm, { enabled_color_themes: ['violet', 'ocean'] });
    fireEvent.click(screen.getByTestId('branding-default-theme-berry'));
    expect(lastForm(onForm)).toMatchObject({ default_color_theme: 'berry', enabled_color_themes: ['violet', 'ocean', 'berry'] });
    fireEvent.click(screen.getByTestId('branding-default-theme-ocean'));
    expect(lastForm(onForm).enabled_color_themes).toEqual(['violet', 'ocean', 'berry']);

    const fresh = vi.fn();
    mount(fresh);
    fireEvent.click(screen.getAllByTestId('branding-default-theme-coral')[1]);
    expect(lastForm(fresh)).toMatchObject({ default_color_theme: 'coral', enabled_color_themes: [] });
  });
});

describe('HostCardSection', () => {
  it('stores the picked card picture and explains the size', () => {
    const onForm = vi.fn();
    render(
      <FormHarness onForm={onForm}>
        {(form, setForm) => <HostCardSection form={form} setForm={setForm} />}
      </FormHarness>,
    );
    expect(screen.getByText(/640 × 480/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Card picture' }), {
      target: { value: 'https://ik.imagekit.io/x/branding/home/card.webp' },
    });
    expect(lastForm(onForm).home_host_cta_image_url).toBe('https://ik.imagekit.io/x/branding/home/card.webp');
  });

  it('edits the Discover card map instead when told to, leaving the host picture alone', () => {
    const onForm = vi.fn();
    render(
      <FormHarness onForm={onForm} initial={{ home_host_cta_image_url: 'https://ik.imagekit.io/x/host.webp' }}>
        {(form, setForm) => <HostCardSection form={form} setForm={setForm} card="discover" />}
      </FormHarness>,
    );
    expect(screen.getByText(/1200 × 400/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Map picture' }), {
      target: { value: 'https://ik.imagekit.io/x/branding/home/map.webp' },
    });
    expect(lastForm(onForm)).toMatchObject({
      home_discover_card_image_url: 'https://ik.imagekit.io/x/branding/home/map.webp',
      home_host_cta_image_url: 'https://ik.imagekit.io/x/host.webp',
    });
  });
});
