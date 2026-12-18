import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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
        WebPosCloseShift: m({ closeVenueShift: shift({ status: 'CLOSED', counted_cash_paise: 53000, difference_paise: -1000 }) }),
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
    expect((await screen.findByTestId('close-shift-difference')).textContent).toContain('Short by');
    expect(sentAs(sent, 'WebPosCloseShift')[0].input).toEqual({ shift_id: 'shift-1', counted_cash_paise: 53000, note: 'Paid the milkman' });
    const reads = sentAs(sent, 'WebPosRegisters').length;
    fireEvent.click(screen.getByTestId('close-shift-done'));
    await waitFor(() => expect(sentAs(sent, 'WebPosRegisters').length).toBe(reads + 1));
  });

  it.each([
    [500, 'Extra'],
    [0, 'Matches exactly'],
  ])('says a difference of %i paise in plain words', async (difference, words) => {
    mountSmart(posTool(), {
      answers: { ...closeReads(), WebPosCloseShift: m({ closeVenueShift: shift({ status: 'CLOSED', counted_cash_paise: 54000, difference_paise: difference }) }) },
    });
    fireEvent.click(await screen.findByTestId('pos-close-till'));
    fireEvent.change(await screen.findByLabelText('Cash counted (₹)'), { target: { value: '540' } });
    fireEvent.click(screen.getByTestId('close-shift-submit'));
    expect((await screen.findByTestId('close-shift-difference')).textContent).toContain(words);
  });

  it('reads figures the server left empty as zero', async () => {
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
    expect((await screen.findByTestId('close-shift-difference')).textContent).toBe('Matches exactly');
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
