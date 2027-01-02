/** The rented-items editor opening: the venue and the caps, or why it cannot. */
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OWNER_RENTAL_ITEMS, RENTAL_ITEMS_CONFIG } from '../src/documents';
import {
  configMock,
  form,
  mount,
  ownerMock,
  PREFIX,
  recordNotices,
  saveButton,
  venue,
} from './support/items-fixtures';

vi.mock('@duncit/rich-text', () => import('./support/rich-text-stub'));
// The picker is not opened here; the real dialog keeps its tab in the URL and needs a router.
vi.mock('@duncit/media-picker', async (orig) => ({ ...(await orig<object>()), MediaPickerDialog: () => null }));

recordNotices();

describe('loading the editor', () => {
  it('shows the owner the saved items, with nothing to save yet', async () => {
    mount([ownerMock(venue()), configMock()]);
    expect(screen.getByRole('progressbar', { name: 'Loading the rented items' })).toBeInTheDocument();

    await form();
    expect(screen.getByRole('heading', { name: 'Racket' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Item name' })).toHaveValue('Racket');
    expect(screen.getByRole('spinbutton', { name: 'Rate' })).toHaveValue(50);
    expect(saveButton()).toBeDisabled();
    // The GST decision belongs to the Venues console only.
    expect(screen.queryByTestId('rental-deposit-gst')).not.toBeInTheDocument();
  });

  it('tells an unapproved venue why it cannot list yet', async () => {
    mount([ownerMock(venue({ status: 'PENDING' })), configMock()]);
    expect(await screen.findByTestId(`${PREFIX}-not-approved`)).toHaveTextContent(
      'Rented items can be listed once the venue is approved.',
    );
    expect(screen.queryByTestId(`${PREFIX}-form`)).not.toBeInTheDocument();
  });

  it('says it could not load when the venue is not there', async () => {
    mount([ownerMock(null), configMock()]);
    expect(await screen.findByTestId(`${PREFIX}-load-error`)).toHaveTextContent('The rented items could not load');
  });

  it('shows the server reason when only the caps fail', async () => {
    mount([
      ownerMock(venue()),
      { request: { query: RENTAL_ITEMS_CONFIG }, result: { errors: [{ message: 'Caps are unavailable' }] } },
    ]);
    expect(await screen.findByTestId(`${PREFIX}-load-error`)).toHaveTextContent('Caps are unavailable');
  });

  it('asks for both again on Retry and opens the form', async () => {
    mount([
      { request: { query: OWNER_RENTAL_ITEMS, variables: { venue_id: 'v1' } }, result: { errors: [{ message: 'Lookup failed' }] } },
      configMock(),
      ownerMock(venue()),
      configMock(),
    ]);
    expect(await screen.findByTestId(`${PREFIX}-load-error`)).toHaveTextContent('Lookup failed');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await form()).toBeInTheDocument();
  });

  it('stays on the error when Retry fails too', async () => {
    const venueAnswer = vi.fn(() => ({ errors: [{ message: 'Lookup failed' }] }));
    const capsAnswer = vi.fn(() => ({ errors: [{ message: 'Caps failed' }] }));
    const venueFails = { request: { query: OWNER_RENTAL_ITEMS, variables: { venue_id: 'v1' } }, result: venueAnswer };
    const capsFail = { request: { query: RENTAL_ITEMS_CONFIG }, result: capsAnswer };
    mount([venueFails, capsFail, venueFails, capsFail].map((mock) => ({ ...mock })));
    await screen.findByTestId(`${PREFIX}-load-error`);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await vi.waitFor(() => expect(capsAnswer).toHaveBeenCalledTimes(2));
    expect(venueAnswer).toHaveBeenCalledTimes(2);
    expect(await screen.findByTestId(`${PREFIX}-load-error`)).toHaveTextContent('Lookup failed');
  });
});
