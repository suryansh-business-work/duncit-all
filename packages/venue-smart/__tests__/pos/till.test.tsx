import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { formatDateTime } from '@duncit/app-settings';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import type { SentOperation } from './scriptedLink';
import { counterReads, m, mountSmart, posTool, q, sentAs, serverError, shift } from './posFixtures';

describe('Closing the till', () => {
  const closeReads = (live: Record<string, unknown> = shift()) => ({ ...counterReads(), WebPosShift: q({ venueShift: live }) });

  it('shows what the till should hold, then the server figures after closing', async () => {
    const sent: SentOperation[] = [];
    mountSmart(posTool(), {
      sent,
      answers: {
        ...closeReads(shift({ pending_upi: 2 })),
        WebPosCloseShift: m({
          closeVenueShift: shift({ status: 'CLOSED', closed_at: '2026-12-17T22:00:00.000Z', order_count: 3, counted_cash_paise: 53000, difference_paise: -1000 }),
        }),
      },
    });
    fireEvent.click(await screen.findByTestId('pos-close-till'));
    expect((await screen.findByTestId('close-shift-expected')).textContent).toContain('540');
    expect(screen.getByText('2 UPI payments are still waiting and are not counted yet.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('close-shift-submit'));
    expect(await screen.findByText('Enter an amount like 250 or 250.50')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Cash counted (₹)'), { target: { value: '530' } });
    fireEvent.change(screen.getByLabelText('Note (optional)'), { target: { value: '  Paid the milkman  ' } });
    fireEvent.click(screen.getByTestId('close-shift-submit'));
    const summary = await screen.findByRole('dialog', { name: 'Shift summary' });
    expect((await within(summary).findByTestId('close-shift-difference')).textContent).toBe('Cash checkShort by ₹10');
    expect(within(summary).getByTestId('close-shift-closed').textContent).toBe(`Closed${formatDateTime('2026-12-17T22:00:00.000Z')}`);
    expect(within(summary).getByTestId('close-shift-bills').textContent).toBe('Paid bills3');
    expect(within(summary).getByTestId('close-shift-counted').textContent).toBe('Cash counted₹530');
    const print = vi.fn();
    vi.stubGlobal('print', print);
    fireEvent.click(within(summary).getByTestId('close-shift-print'));
    expect(print).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
    expect(sentAs(sent, 'WebPosCloseShift')[0].input).toEqual({ shift_id: 'shift-1', counted_cash_paise: 53000, note: 'Paid the milkman' });
    const reads = sentAs(sent, 'WebPosRegisters').length;
    fireEvent.click(screen.getByTestId('close-shift-done'));
    await waitFor(() => expect(sentAs(sent, 'WebPosRegisters').length).toBe(reads + 1));
  });

  it.each([
    [500, '₹5 extra'],
    [0, 'Cash matches'],
  ])('says a difference of %i paise in plain words', async (difference, words) => {
    mountSmart(posTool(), {
      answers: { ...closeReads(), WebPosCloseShift: m({ closeVenueShift: shift({ status: 'CLOSED', counted_cash_paise: 54000, difference_paise: difference }) }) },
    });
    fireEvent.click(await screen.findByTestId('pos-close-till'));
    fireEvent.change(await screen.findByLabelText('Cash counted (₹)'), { target: { value: '540' } });
    fireEvent.click(screen.getByTestId('close-shift-submit'));
    expect((await screen.findByTestId('close-shift-difference')).textContent).toContain(words);
  });

  it('reads figures the server left empty as zero, and leaves them off the summary', async () => {
    mountSmart(posTool(), {
      answers: {
        ...closeReads(shift({ totals: null, expected_cash_paise: null })),
        WebPosCloseShift: m({ closeVenueShift: shift({ status: 'CLOSED', expected_cash_paise: null, counted_cash_paise: null, difference_paise: null }) }),
      },
    });
    fireEvent.click(await screen.findByTestId('pos-close-till'));
    expect((await screen.findByTestId('close-shift-expected')).textContent).toContain('0');
    fireEvent.change(screen.getByLabelText('Cash counted (₹)'), { target: { value: '0' } });
    fireEvent.click(screen.getByTestId('close-shift-submit'));
    expect(await screen.findByTestId('close-shift-rows')).toBeTruthy();
    expect(screen.queryByTestId('close-shift-counted')).toBeNull();
    expect(screen.queryByTestId('close-shift-difference')).toBeNull();
  });

  it('keeps the count open when closing fails, and closing without closing reads nothing again', async () => {
    const sent: SentOperation[] = [];
    mountSmart(posTool(), { sent, answers: { ...closeReads(), WebPosCloseShift: serverError('INTERNAL', 'Try later') } });
    fireEvent.click(await screen.findByTestId('pos-close-till'));
    fireEvent.change(await screen.findByLabelText('Cash counted (₹)'), { target: { value: '540' } });
    fireEvent.click(screen.getByTestId('close-shift-submit'));
    expect(await screen.findByText('Try later')).toBeTruthy();
    expect(screen.getByTestId('close-shift-form')).toBeTruthy();
    const reads = sentAs(sent, 'WebPosRegisters').length;
    fireEvent.click(screen.getByTestId('close-shift-cancel'));
    await waitFor(() => expect(screen.queryByTestId('close-shift-form')).toBeNull());
    expect(sentAs(sent, 'WebPosRegisters').length).toBe(reads);
  });

  it('shows a failed shift read with Try again', async () => {
    let fail = true;
    mountSmart(posTool(), {
      answers: { ...counterReads(), WebPosShift: () => (fail ? serverError('INTERNAL', 'Shift unreadable') : q({ venueShift: shift() })) },
    });
    fireEvent.click(await screen.findByTestId('pos-close-till'));
    const alert = await screen.findByTestId('close-shift-error');
    fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('close-shift-expected')).toBeTruthy();
  });

  it('runs only the flags it needs: KITCHEN and REPORTS are not the counter', async () => {
    mountSmart(posTool(), { flags: [VENUE_SMART_FLAGS.POS], answers: counterReads() });
    expect(await screen.findByTestId('pos-menu')).toBeTruthy();
  });
});
