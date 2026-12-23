import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ReputationSettingsForm from './settings.form';
import { BRAND_VOICE_MAX, PLACE_ID_MAX } from './settings.types';

const SAVED = {
  venue_id: 'venue-1',
  google_place_id: 'ChIJabcdefghij',
  ai_enabled: true,
  brand_voice: 'Warm and short',
  reply_style: 'FRIENDLY',
  complaints_enabled: true,
} as const;

const placeId = () => screen.getByRole('textbox', { name: /^Google place ID/ });
const voice = () => screen.getByRole('textbox', { name: /^Brand voice/ });

describe('ReputationSettingsForm', () => {
  it('opens on what the venue saved and sends it back unchanged', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<ReputationSettingsForm settings={SAVED} onSubmit={onSubmit} />);
    expect(placeId()).toHaveValue('ChIJabcdefghij');
    expect(voice()).toHaveValue('Warm and short');
    expect(screen.getByRole('combobox', { name: 'Default tone' })).toHaveTextContent('Friendly');
    expect(screen.getByRole('switch', { name: 'Use AI for reply drafts and suggestions' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Open a complaint for ratings of 2 stars or less' })).toBeChecked();
    fireEvent.click(screen.getByTestId('reputation-settings-submit'));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        { google_place_id: 'ChIJabcdefghij', ai_enabled: true, brand_voice: 'Warm and short', reply_style: 'FRIENDLY', complaints_enabled: true },
        expect.anything(),
      ),
    );
  });

  it('takes an empty place ID and voice, trimmed', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<ReputationSettingsForm settings={SAVED} onSubmit={onSubmit} />);
    fireEvent.change(placeId(), { target: { value: '   ' } });
    fireEvent.change(voice(), { target: { value: '' } });
    fireEvent.click(screen.getByTestId('reputation-settings-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ google_place_id: '', brand_voice: '' }), expect.anything()));
  });

  it('refuses a place ID longer than Google’s', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<ReputationSettingsForm settings={SAVED} onSubmit={onSubmit} />);
    expect(placeId()).toHaveAttribute('maxlength', String(PLACE_ID_MAX));
    fireEvent.change(placeId(), { target: { value: 'x'.repeat(PLACE_ID_MAX + 1) } });
    fireEvent.click(screen.getByTestId('reputation-settings-submit'));
    expect(await screen.findByText('That does not look like a Google place ID')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a brand voice longer than the limit', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<ReputationSettingsForm settings={SAVED} onSubmit={onSubmit} />);
    expect(voice()).toHaveAttribute('maxlength', String(BRAND_VOICE_MAX));
    fireEvent.change(voice(), { target: { value: 'x'.repeat(BRAND_VOICE_MAX + 1) } });
    fireEvent.click(screen.getByTestId('reputation-settings-submit'));
    expect(await screen.findByText(`Keep it under ${BRAND_VOICE_MAX} characters`)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
