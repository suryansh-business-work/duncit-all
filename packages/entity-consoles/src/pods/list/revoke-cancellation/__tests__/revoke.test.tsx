import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ADMIN_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/app-settings';
import RefundLedger from '../RefundLedger';
import RevokeSummary from '../RevokeSummary';
import RevokeForm from '../revoke.form';
import { blockedMessage, blockingReason } from '../revoke.messages';
import { needsReplacement, preview } from './revoke.fixtures';

const t = createTranslator({ locale: 'en-IN', fallback: flattenCatalogue(ADMIN_BUNDLE) }).t;

describe('RefundLedger', () => {
  it('says reopening costs nothing when nobody was refunded', () => {
    render(<RefundLedger refunds={[]} lossTotal={0} heldTotal={0} currencySymbol="₹" />);
    expect(screen.getByText('Nobody was refunded for this pod, so revoking costs nothing.')).toBeInTheDocument();
    expect(screen.queryByText('Cancellation refunds')).not.toBeInTheDocument();
  });

  it('lists each payer with the state of their refund and totals loss apart from held', () => {
    const data = preview();
    render(<RefundLedger refunds={data.refunds} lossTotal={data.loss_total} heldTotal={data.held_total} currencySymbol="₹" />);
    expect(screen.getByText('Ananya Iyer')).toBeInTheDocument();
    // A payer with no name is still identifiable by their email.
    expect(screen.getAllByText('ben@example.com').length).toBeGreaterThan(0);
    expect(screen.getByText('Paid back')).toBeInTheDocument();
    expect(screen.getByText('Scheduled')).toBeInTheDocument();
    expect(screen.getByText('Loss — already paid back, not recoverable').nextSibling).toHaveTextContent('₹1,250.00');
    expect(screen.getByText('Scheduled — revoking cancels this, at no cost').nextSibling).toHaveTextContent('₹400.00');
  });
});

describe('RevokeSummary', () => {
  it('shows the cancellation, the schedule, the slot and the minimum-guests risk', () => {
    render(
      <RevokeSummary
        preview={preview({
          min_paid_guests: 7,
          paid_guests: 2,
          next_cutoff_at: '2099-01-01T05:00:00.000Z',
          auto_cancel_risk: true,
          voided_booking_count: 3,
          needs_venue_approval: true,
        })}
      />,
    );
    const section = screen.getByRole('region', { name: 'What comes back' });
    expect(section).toHaveTextContent('fewer than 7 paid guests');
    expect(screen.getByText('Cancelled on')).toBeInTheDocument();
    expect(screen.getByText('Date and time').nextSibling?.textContent).toContain(' – ');
    expect(screen.getByText('Its own slot is taken back')).toBeInTheDocument();
    expect(screen.getByText('2 of 7 needed')).toBeInTheDocument();
    expect(screen.getByText('Next minimum-guests check')).toBeInTheDocument();
    expect(screen.getByText('Refunded bookings that will be removed: 3')).toBeInTheDocument();
    expect(screen.getByText(/^Unless 5 more paid guests book by .+, the pod is cancelled again automatically\.$/)).toBeInTheDocument();
    expect(screen.getByText(/comes back offline until it does/)).toBeInTheDocument();
  });

  it('leaves out what an online pod with no minimum never had', () => {
    render(
      <RevokeSummary
        preview={preview({ cancel_reason: '', cancelled_at: null, pod_date_time: null, pod_end_date_time: null, slot_state: 'NONE' })}
      />,
    );
    expect(screen.getByText('No venue slot (online pod)')).toBeInTheDocument();
    for (const label of ['Cancellation reason', 'Cancelled on', 'Date and time', 'Paid guests after reopening', 'Next minimum-guests check']) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says the slot is gone when it was deleted or taken', () => {
    render(<RevokeSummary preview={preview({ slot_state: 'TAKEN' })} />);
    expect(screen.getByText('Its slot is gone — pick a replacement below')).toBeInTheDocument();
  });
});

describe('revoke.messages', () => {
  it('words every reason the server can give', () => {
    const p = preview({
      replacement_error: 'That slot starts after this pod.',
      inventory_shortfalls: [{ product_id: 'p1', product_name: 'Mats' }, { product_id: 'p2', product_name: 'Cones' }],
      paid_guests: 2,
      min_paid_guests: 7,
    });
    expect(blockedMessage(p, 'NOT_CANCELLED', t)).toBe('This pod is not cancelled — there is nothing to revoke.');
    expect(blockedMessage(p, 'POD_DATE_PASSED', t)).toMatch(/^This pod started on .+\./);
    expect(blockedMessage(preview({ pod_date_time: null }), 'POD_DATE_PASSED', t)).toMatch(/^This pod started on \./);
    expect(blockedMessage(p, 'REPLACEMENT_SLOT_REQUIRED', t)).toBe('Pick a replacement slot');
    expect(blockedMessage(p, 'REPLACEMENT_SLOT_INVALID', t)).toBe('That replacement slot cannot carry this booking: That slot starts after this pod.');
    expect(blockedMessage(preview(), 'REPLACEMENT_SLOT_INVALID', t)).toBe('That replacement slot cannot carry this booking: ');
    expect(blockedMessage(p, 'INVENTORY_SHORT', t)).toBe('Not enough stock left for: Mats, Cones.');
    expect(blockedMessage(p, 'BELOW_MINIMUM_AFTER_CUTOFF', t)).toMatch(/with 2 of 7 paid guests/);
  });

  it('lets the dialog fix a missing replacement but nothing else', () => {
    expect(blockingReason(null)).toBeNull();
    expect(blockingReason(needsReplacement())).toBeNull();
    expect(blockingReason(preview({ blocked_reasons: ['REPLACEMENT_SLOT_REQUIRED', 'INVENTORY_SHORT'] }))).toBe('INVENTORY_SHORT');
  });
});

describe('RevokeForm', () => {
  const props = { open: true, podTitle: 'Sunday Chess', checking: false, saving: false, onClose: vi.fn(), onSlotChange: vi.fn(), onSubmit: vi.fn() };
  const confirm = () => screen.getByRole('button', { name: 'Reopen pod' });

  it('reopens on its own slot without asking for a replacement', async () => {
    const onSubmit = vi.fn();
    render(<RevokeForm {...props} preview={preview()} onSubmit={onSubmit} />);
    expect(screen.getByText(/"Sunday Chess" comes back with the same link/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    await userEvent.click(confirm());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ venue_slot_id: '' }));
  });

  it('asks for a replacement, reports each pick and enables Reopen only once the server agrees', async () => {
    const onSlotChange = vi.fn();
    const onSubmit = vi.fn();
    const { rerender } = render(<RevokeForm {...props} preview={needsReplacement()} onSlotChange={onSlotChange} onSubmit={onSubmit} />);
    expect(confirm()).toBeDisabled();
    // A missing replacement is asked for by the picker, not shouted as an error.
    expect(screen.queryByText('Pick a replacement slot')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(await screen.findByRole('option', { name: /Lawn/ }));
    await waitFor(() => expect(onSlotChange).toHaveBeenLastCalledWith('slot-new'));

    rerender(<RevokeForm {...props} preview={needsReplacement()} checking onSlotChange={onSlotChange} onSubmit={onSubmit} />);
    expect(confirm()).toBeDisabled();
    rerender(
      <RevokeForm
        {...props}
        preview={needsReplacement({ can_revoke: true, blocked_reason: null, blocked_reasons: [] })}
        onSlotChange={onSlotChange}
        onSubmit={onSubmit}
      />,
    );
    await userEvent.click(confirm());
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ venue_slot_id: 'slot-new' }));
  });

  it('says why a picked slot or the stock blocks the reopen', () => {
    render(
      <RevokeForm
        {...props}
        preview={needsReplacement({
          blocked_reasons: ['REPLACEMENT_SLOT_INVALID', 'INVENTORY_SHORT'],
          replacement_error: 'That slot is at another venue.',
          inventory_shortfalls: [{ product_id: 'p1', product_name: 'Mats' }],
        })}
      />,
    );
    expect(screen.getByText('That replacement slot cannot carry this booking: That slot is at another venue.')).toBeInTheDocument();
    expect(screen.getByText('Not enough stock left for: Mats.')).toBeInTheDocument();
    expect(confirm()).toBeDisabled();
  });

  it('tells the admin to get a slot added when the venue has none that fits', () => {
    render(<RevokeForm {...props} preview={needsReplacement({ replacement_options: [] })} />);
    expect(screen.getByText(/No open slot at this venue covers the original date and time/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('renders before the preview has loaded, with Reopen disabled', () => {
    render(<RevokeForm {...props} preview={null} />);
    expect(screen.getByText(/costs nothing/)).toBeInTheDocument();
    expect(confirm()).toBeDisabled();
  });

  it('keeps the pod cancelled on Keep it cancelled, and locks that while saving', async () => {
    const onClose = vi.fn();
    const { rerender } = render(<RevokeForm {...props} preview={preview()} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Keep it cancelled' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(<RevokeForm {...props} preview={preview()} onClose={onClose} saving />);
    expect(screen.getByRole('button', { name: 'Keep it cancelled' })).toBeDisabled();
    expect(within(screen.getByRole('dialog')).getByText('Reopen this pod?')).toBeInTheDocument();
  });
});

