import { fireEvent, screen } from '@testing-library/react-native';

import { AlreadyBookedDialog } from '@/components/checkout/AlreadyBookedDialog';
import { renderWithProviders } from '@/utils/test-utils';

describe('AlreadyBookedDialog', () => {
  it('explains the booking and offers Pod History, staying put or closing (mWeb twin)', () => {
    const onClose = jest.fn();
    const onHistory = jest.fn();
    renderWithProviders(<AlreadyBookedDialog open onClose={onClose} onHistory={onHistory} />);
    expect(screen.getByTestId('already-booked-dialog-title')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('already-booked-history'));
    expect(onHistory).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('already-booked-stay'));
    fireEvent.press(screen.getByTestId('already-booked-dialog-close'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
