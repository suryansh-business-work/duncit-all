import { screen } from '@testing-library/react-native';

import { renderWithTheme } from '@/test-utils';
import { OtpExpiry } from '../OtpExpiry';

describe('OtpExpiry', () => {
  it('counts a live code down, under the id the screen gives it', () => {
    renderWithTheme(<OtpExpiry clock={{ resendIn: 0, expiresIn: 299 }} testID="login-expiry" />);
    expect(screen.getByTestId('login-expiry')).toHaveTextContent('Code expires in 4:59');
    expect(screen.getByTestId('login-expiry').props.role).toBe('timer');
  });

  it('announces that the code has expired', () => {
    renderWithTheme(<OtpExpiry clock={{ resendIn: 0, expiresIn: 0 }} />);
    expect(screen.getByTestId('otp-expiry')).toHaveTextContent(
      'This code has expired. Ask for a new one.',
    );
    expect(screen.getByTestId('otp-expiry').props.role).toBe('status');
  });

  it('shows nothing before a code is sent', () => {
    renderWithTheme(<OtpExpiry clock={{ resendIn: 30, expiresIn: null }} />);
    expect(screen.queryByTestId('otp-expiry')).toBeNull();
  });
});
