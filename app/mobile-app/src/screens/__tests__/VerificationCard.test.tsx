import { act, fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'tamagui';

import { CardAction, VerificationCard } from '@/screens/VerificationScreen/VerificationCard';
import type { Verification } from '@/hooks/useVerifications';
import { renderWithProviders } from '@/utils/test-utils';

const row = (over: Record<string, unknown> = {}) =>
  ({
    type: 'PAN',
    status: 'NOT_SUBMITTED',
    document_url: null,
    address: null,
    reject_reason: null,
    ...over,
  }) as unknown as Verification;

function renderCard(item: Verification) {
  renderWithProviders(
    <VerificationCard item={item}>
      <Text testID="card-body">body</Text>
    </VerificationCard>,
  );
}

describe('VerificationCard accordion (native)', () => {
  it('opens a not-yet-verified type yellow, with its action showing', () => {
    renderCard(row());
    expect(screen.getByTestId('verification-PAN-toggle')).toHaveProp('aria-expanded', true);
    expect(screen.getByTestId('card-body')).toBeVisible();
  });

  it('keeps a verified type closed and green until the person opens it', async () => {
    renderCard(row({ status: 'APPROVED' }));
    expect(screen.getByTestId('verification-PAN-toggle')).toHaveProp('aria-expanded', false);
    expect(screen.queryByTestId('card-body')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-PAN-toggle'));
    });
    expect(screen.getByTestId('verification-PAN-toggle')).toHaveProp('aria-expanded', true);
    expect(screen.getByTestId('card-body')).toBeVisible();
  });

  it('closes an open type when its header is pressed', async () => {
    renderCard(row());
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-PAN-toggle'));
    });
    expect(screen.queryByTestId('card-body')).toBeNull();
  });

  it('names the type and its status for a screen reader', () => {
    renderCard(row({ status: 'REJECTED', reject_reason: 'Blurry photo' }));
    expect(screen.getByLabelText('PAN, Rejected')).toBeOnTheScreen();
    expect(screen.getByText('Blurry photo')).toBeOnTheScreen();
  });
});

describe('CardAction', () => {
  it('pins its button while the card is open, and hides it with a closed card', async () => {
    renderWithProviders(
      <VerificationCard item={row()}>
        <CardAction testID="card-action">
          <Text testID="card-submit">send</Text>
        </CardAction>
      </VerificationCard>,
    );
    expect(screen.getByTestId('card-action')).toBeVisible();
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-PAN-toggle'));
    });
    expect(screen.queryByTestId('card-action')).toBeNull();
    // Still in the hidden body, as the rest of the card is.
    expect(screen.getByTestId('card-submit', { includeHiddenElements: true })).toBeTruthy();
  });
});
