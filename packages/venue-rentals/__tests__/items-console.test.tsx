/** The Venues console's GST decision, and the terms field for a venue with none yet. */
import { type MockedResponse } from '@apollo/client/testing';
import type { RentalItemsValues } from '@duncit/utils';
import { fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { ADMIN_RENTAL_ITEMS } from '../src/documents';
import RentalTermsField from '../src/items/RentalTermsField';
import { configMock, form, gstRequest, mount, notices, recordNotices, venue } from './support/items-fixtures';

vi.mock('@duncit/rich-text', () => import('./support/rich-text-stub'));
// The picker is not opened here; the real dialog keeps its tab in the URL and needs a router.
vi.mock('@duncit/media-picker', async (orig) => ({ ...(await orig<object>()), MediaPickerDialog: () => null }));

recordNotices();

describe('the Venues console', () => {
  const adminVenue: MockedResponse = {
    request: { query: ADMIN_RENTAL_ITEMS, variables: { venue_id: 'v1' } },
    result: { data: { venue: venue() } },
  };
  const gstSwitch = async () => {
    await form();
    return screen.getByLabelText('Charge GST on refundable deposits');
  };

  it('turns GST on deposits on', async () => {
    mount(
      [
        adminVenue,
        configMock(),
        { request: gstRequest, result: { data: { setVenueRentalDepositGst: { venue_id: 'v1', rental_deposit_gst: true } } } },
      ],
      { mode: 'admin' },
    );
    const toggle = await gstSwitch();
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);

    await vi.waitFor(() => expect(notices).toEqual([{ message: 'GST on deposits updated', severity: 'success' }]));
    expect(toggle).toBeChecked();
  });

  it('keeps the asked value when the server does not echo one', async () => {
    mount(
      [
        adminVenue,
        configMock(),
        { request: gstRequest, result: { data: { setVenueRentalDepositGst: { venue_id: 'v1', rental_deposit_gst: null } } } },
      ],
      { mode: 'admin' },
    );
    const toggle = await gstSwitch();
    fireEvent.click(toggle);

    await vi.waitFor(() => expect(notices).toHaveLength(1));
    expect(toggle).toBeChecked();
  });

  it('puts the switch back and says why when it is refused', async () => {
    mount([adminVenue, configMock(), { request: gstRequest, result: { errors: [{ message: 'Not allowed' }] } }], {
      mode: 'admin',
    });
    const toggle = await gstSwitch();
    fireEvent.click(toggle);

    await vi.waitFor(() => expect(notices).toEqual([{ message: 'Not allowed', severity: 'error' }]));
    expect(toggle).not.toBeChecked();
  });
});

describe('the terms field', () => {
  function NoTermsYet() {
    const { control } = useForm<RentalItemsValues>({ defaultValues: { offers_rentals: false, items: [] } });
    return <RentalTermsField control={control} />;
  }

  it('opens empty, with its hint, for a venue that never wrote any', () => {
    render(<NoTermsYet />);
    expect(screen.getByRole('textbox', { name: 'Your rental terms' })).toHaveValue('');
    expect(screen.getByRole('group', { name: 'Your rental terms' })).toHaveTextContent(
      'Shown to every guest who rents from you',
    );
  });
});
