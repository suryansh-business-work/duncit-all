import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { createTheme, ThemeProvider } from '@mui/material';
import { describe, expect, it } from 'vitest';
import PaymentLottie from '../PaymentLottie';

const theme = createTheme({ palette: { primary: { main: '#6b2fd9' } } });

const tick = (brand?: boolean) => {
  render(
    <ThemeProvider theme={theme}>
      <PaymentLottie variant="success" brand={brand} />
    </ThemeProvider>,
  );
  return screen.getByTestId('payment-lottie-success');
};

describe('PaymentLottie success tick', () => {
  it("draws a booking or payment success in the theme's own colour", () => {
    expect(tick(true)).toHaveStyle({ color: 'rgb(107, 47, 217)' });
  });

  it('keeps the success colour everywhere else', () => {
    expect(tick()).not.toHaveStyle({ color: 'rgb(107, 47, 217)' });
  });
});
