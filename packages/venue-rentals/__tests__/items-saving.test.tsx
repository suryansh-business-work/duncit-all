/** Saving a venue's list: checked against the server's caps, sent whole, each kept item with its id. */
import type { RentalItemsConfig } from '@duncit/utils';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  configMock,
  form,
  mount,
  notices,
  ownerMock,
  PHOTOS,
  PREFIX,
  recordNotices,
  saveButton,
  saveRequest,
  type,
  venue,
} from './support/items-fixtures';

vi.mock('@duncit/rich-text', () => import('./support/rich-text-stub'));
// The picker is not opened here; the real dialog keeps its tab in the URL and needs a router.
vi.mock('@duncit/media-picker', async (orig) => ({ ...(await orig<object>()), MediaPickerDialog: () => null }));

recordNotices();

describe('saving the list', () => {
  it('sends the whole list, reports it and settles on what was stored', async () => {
    const stored = venue();
    stored.rental_items[0].rate = 60;
    const onSaved = vi.fn();
    mount(
      [ownerMock(venue()), configMock(), { request: saveRequest({ rate: 60 }), result: { data: { updateApprovedVenue: stored } } }],
      { onSaved },
    );
    await form();
    type('spinbutton', 'Rate', '60');
    fireEvent.click(saveButton());

    await vi.waitFor(() => expect(notices).toEqual([{ message: 'Rented items saved', severity: 'success' }]));
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 'v1' }));
    await vi.waitFor(() => expect(saveButton()).toBeDisabled());
    expect(screen.getByRole('spinbutton', { name: 'Rate' })).toHaveValue(60);
  });

  it('carries the switches, the terms and a removed photo', async () => {
    const answer = vi.fn(() => ({ data: { updateApprovedVenue: venue() } }));
    mount([
      ownerMock(venue()),
      configMock(),
      { request: saveRequest({ images: [PHOTOS[1]], is_available: false }, false, '<p>No refunds</p>'), result: answer },
    ]);
    await form();
    fireEvent.click(screen.getByLabelText('We rent out items'));
    fireEvent.click(screen.getByLabelText('Available to rent'));
    type('textbox', 'Your rental terms', '<p>No refunds</p>');
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo 1 of Racket' }));
    fireEvent.click(saveButton());

    await vi.waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId(`${PREFIX}-error`)).not.toBeInTheDocument();
  });

  it('shows the server refusal and keeps the edit', async () => {
    mount([
      ownerMock(venue()),
      configMock(),
      { request: saveRequest({ rate: 60 }), result: { errors: [{ message: 'Rate is above the cap' }] } },
    ]);
    await form();
    type('spinbutton', 'Rate', '60');
    fireEvent.click(saveButton());

    expect(await screen.findByTestId(`${PREFIX}-error`)).toHaveTextContent('Rate is above the cap');
    expect(screen.getByRole('spinbutton', { name: 'Rate' })).toHaveValue(60);
    expect(notices).toEqual([]);
  });

  it('claims nothing when the server answers with no venue', async () => {
    const answer = vi.fn(() => ({ data: { updateApprovedVenue: null } }));
    const onSaved = vi.fn();
    mount([ownerMock(venue()), configMock(), { request: saveRequest({ rate: 60 }), result: answer }], { onSaved });
    await form();
    type('spinbutton', 'Rate', '60');
    fireEvent.click(saveButton());

    await vi.waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(saveButton()).toBeEnabled());
    expect(onSaved).not.toHaveBeenCalled();
    expect(notices).toEqual([]);
  });
});

describe('the caps', () => {
  it.each<[string, () => void, Partial<RentalItemsConfig>, string]>([
    ['a cleared rate', () => type('spinbutton', 'Rate', ''), {}, 'Enter a whole number from 1 to 5000'],
    [
      'more per guest than there are units',
      () => type('spinbutton', 'Units per pod', '1'),
      {},
      'A guest cannot rent more than the units you have',
    ],
    [
      'terms that are too long',
      () => type('textbox', 'Your rental terms', 'x'.repeat(41)),
      { rental_terms_max: 40 },
      'Keep the terms under 40 characters',
    ],
    [
      'too many photos',
      () => type('textbox', 'Item name', 'Bat'),
      { rental_image_limit: 1 },
      'An item can have at most 1 photos',
    ],
  ])('refuses %s before sending', async (_case, edit, caps, message) => {
    mount([ownerMock(venue()), configMock(caps)]);
    await form();
    edit();
    fireEvent.click(saveButton());

    expect(await screen.findByText(message)).toBeInTheDocument();
    // Nothing was sent: an unmocked mutation would have raised the form's own alert.
    expect(screen.queryByTestId(`${PREFIX}-error`)).not.toBeInTheDocument();
  });

  it('adds up to the item limit and removes down to none', async () => {
    mount([ownerMock(venue()), configMock()]);
    await form();
    const add = screen.getByRole('button', { name: 'Add item' });
    fireEvent.click(add);

    expect(screen.getByRole('heading', { name: 'Item 2' })).toBeInTheDocument();
    expect(add).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Remove Item 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Racket' }));
    expect(screen.getByText('No items yet. Add the first thing guests can rent.')).toBeInTheDocument();
    expect(add).toBeEnabled();
  });
});
