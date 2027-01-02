import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AlreadyBookedDialog from '../AlreadyBookedDialog';
import { fallbackT } from '../../../i18n/fallback';

describe('AlreadyBookedDialog', () => {
  it('explains the booking and offers Pod History, staying put or closing', () => {
    const onClose = vi.fn();
    const onHistory = vi.fn();
    render(<AlreadyBookedDialog open onClose={onClose} onHistory={onHistory} />);
    expect(screen.getByRole('dialog')).toHaveTextContent(fallbackT('mweb.checkout.alreadyBookedMessage'));
    fireEvent.click(screen.getByTestId('already-booked-history'));
    expect(onHistory).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('already-booked-stay'));
    fireEvent.click(screen.getByTestId('already-booked-dialog-close'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('draws nothing while closed', () => {
    render(<AlreadyBookedDialog open={false} onClose={vi.fn()} onHistory={vi.fn()} />);
    expect(screen.queryByTestId('already-booked-history')).not.toBeInTheDocument();
  });
});
