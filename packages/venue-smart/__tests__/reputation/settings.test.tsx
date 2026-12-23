import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { m, mountReputation, sentAs, serverError, settings, VENUE, type SentOperation } from './reputationFixtures';
import type { ScriptedAnswer } from '../pos/scriptedLink';

const open = (answers: Record<string, ScriptedAnswer> = {}, sent: SentOperation[] = []) =>
  mountReputation({ sent, sectionTab: { value: 'settings', onChange: vi.fn() }, answers });

describe('Reviews & ratings settings', () => {
  it('opens on what the venue saved, sends the change, says Saved and reads the settings again', async () => {
    const sent: SentOperation[] = [];
    open({ VenueReputationSaveSettings: m({ saveVenueReputationSettings: settings({ ai_enabled: false }) }) }, sent);
    const form = await screen.findByTestId('reputation-settings-form');
    expect(within(form).getByRole('textbox', { name: /Google place ID/ })).toHaveValue('ChIJabcdefghij');
    expect(within(form).getByRole('switch', { name: 'Use AI for reply drafts and suggestions' })).toBeChecked();
    expect(within(form).getByRole('combobox', { name: 'Default tone' })).toHaveTextContent('Friendly');
    fireEvent.click(within(form).getByRole('switch', { name: 'Use AI for reply drafts and suggestions' }));
    fireEvent.change(within(form).getByRole('textbox', { name: /Brand voice/ }), { target: { value: '  Calm and kind  ' } });
    fireEvent.mouseDown(within(form).getByRole('combobox', { name: 'Default tone' }));
    fireEvent.click(screen.getByRole('option', { name: 'Professional' }));
    fireEvent.click(within(form).getByRole('switch', { name: 'Open a complaint for ratings of 2 stars or less' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(sentAs(sent, 'VenueReputationSaveSettings')).toEqual([
      {
        venue_id: VENUE,
        input: { google_place_id: 'ChIJabcdefghij', ai_enabled: false, brand_voice: 'Calm and kind', reply_style: 'PROFESSIONAL', complaints_enabled: false },
      },
    ]);
    expect(sentAs(sent, 'VenueReputationSettings').length).toBeGreaterThan(1);
  });

  it('refuses a place ID longer than Google’s and sends nothing', async () => {
    const sent: SentOperation[] = [];
    open({}, sent);
    const form = await screen.findByTestId('reputation-settings-form');
    fireEvent.change(within(form).getByRole('textbox', { name: /Google place ID/ }), { target: { value: 'x'.repeat(201) } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await within(form).findByText('That does not look like a Google place ID')).toBeInTheDocument();
    expect(sentAs(sent, 'VenueReputationSaveSettings')).toHaveLength(0);
  });

  it('shows the server’s reason when it refuses the place ID', async () => {
    open({ VenueReputationSaveSettings: serverError('BAD_USER_INPUT', 'That is not a Google place ID') });
    const form = await screen.findByTestId('reputation-settings-form');
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await screen.findByTestId('reputation-settings-error')).toHaveTextContent('That is not a Google place ID');
    expect(screen.queryByText('Saved')).toBeNull();
  });
});
