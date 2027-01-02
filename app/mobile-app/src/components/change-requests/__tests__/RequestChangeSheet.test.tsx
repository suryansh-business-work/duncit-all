import { fireEvent, screen } from '@testing-library/react-native';

import { RequestChangeSheet } from '@/components/change-requests/RequestChangeSheet';
import { renderWithProviders } from '@/utils/test-utils';

const draw = (over: Partial<Parameters<typeof RequestChangeSheet>[0]> = {}) => {
  const props = {
    open: true,
    role: 'VENUE' as const,
    penalty: 5,
    attendeeCount: 8,
    busy: false,
    onClose: jest.fn(),
    onConfirm: jest.fn(),
    ...over,
  };
  renderWithProviders(<RequestChangeSheet {...props} />);
  return props;
};

describe('RequestChangeSheet', () => {
  it('refuses to file without a reason, then files the trimmed one', () => {
    const props = draw();

    fireEvent.press(screen.getByTestId('request-change-confirm'));
    expect(props.onConfirm).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId('request-change-reason-input'), '  Flooded  ');
    fireEvent.press(screen.getByTestId('request-change-confirm'));
    expect(props.onConfirm).toHaveBeenCalledWith('Flooded');
  });

  it('warns about the points and the seats already sold, and Not now files nothing', () => {
    const props = draw();
    expect(screen.getByTestId('request-change-penalty')).toHaveTextContent(/5/);
    expect(screen.getByTestId('request-change-attendees')).toHaveTextContent(/8/);

    fireEvent.press(screen.getByTestId('request-change-cancel'));

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).not.toHaveBeenCalled();
  });
});
