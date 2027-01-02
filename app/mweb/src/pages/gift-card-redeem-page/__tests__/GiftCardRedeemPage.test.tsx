/** The Redeem page: its two doors, and the code door's full-width check. */
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { fallbackT } from '../../../i18n/fallback';
import { GIFT_CARD_BY_CODE } from '../../gift-cards-page/queries';
import GiftCardRedeemPage from '..';

vi.mock('../PhysicalCardRedeem', () => ({ default: () => <p data-testid="physical-redeem" /> }));
vi.mock('../../gift-cards-page/HowItWorksCard', () => ({ default: () => <p data-testid="how-it-works" /> }));
// The looked-up card has its own suite; here only that a hit reaches it.
vi.mock('../../gift-cards-page/GiftCardRedeemView', () => ({
  default: ({ card }: Readonly<{ card: { code: string } }>) => <p data-testid="found-card">{card.code}</p>,
}));

const card = {
  __typename: 'GiftCard',
  id: 'gc-1',
  code: 'DUN-1',
  scope_type: 'SHOP',
  scope_category_id: null,
  scope_name: '',
  scope_image_url: '',
  scope_image_front_url: '',
  scope_image_back_url: '',
  design_name: '',
  initial_amount: 1000,
  balance: 1000,
  status: 'ACTIVE',
  recipient_email: '',
  recipient_name: '',
  message: '',
  redeemed: false,
  redeemed_at: null,
  expires_at: '2027-12-31T00:00:00.000Z',
  created_at: '2027-01-01T00:00:00.000Z',
  sender_name: 'Rohan',
};

const renderPage = (mocks: MockedResponse[] = []) =>
  render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter initialEntries={['/gift-cards/redeem']}>
        <GiftCardRedeemPage />
      </MemoryRouter>
    </MockedProvider>,
  );

const typeCode = (value: string) => fireEvent.change(screen.getByTestId('gift-card-code-input'), { target: { value } });

describe('GiftCardRedeemPage', () => {
  it('opens on the code door and swaps to the printed card door', () => {
    renderPage();
    expect(screen.getByRole('tab', { name: fallbackT('mweb.giftCards.redeemModeCode') })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByTestId('physical-redeem')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: fallbackT('mweb.giftCards.redeemModePhysical') }));
    expect(screen.getByTestId('physical-redeem')).toBeInTheDocument();
    expect(screen.queryByTestId('gift-card-code-input')).not.toBeInTheDocument();
    expect(screen.getByTestId('how-it-works')).toBeInTheDocument();
  });

  it('checks a typed code from the full-width button, disabled until there is one', async () => {
    renderPage([{ request: { query: GIFT_CARD_BY_CODE, variables: { code: 'DUN-1' } }, result: { data: { giftCardByCode: card } } }]);
    const check = screen.getByTestId('gift-card-check');
    expect(check).toHaveClass('MuiButton-fullWidth');
    expect(check).toBeDisabled();
    typeCode(' DUN-1 ');
    fireEvent.click(check);
    await waitFor(() => expect(screen.getByTestId('found-card')).toHaveTextContent('DUN-1'));
  });

  it('says a refused code could not be redeemed', async () => {
    renderPage([{ request: { query: GIFT_CARD_BY_CODE, variables: { code: 'NOPE' } }, result: { errors: [{ message: 'Unknown code' }] } }]);
    typeCode('NOPE');
    fireEvent.click(screen.getByTestId('gift-card-check'));
    expect(await screen.findByTestId('gift-card-lookup-error')).toHaveTextContent(fallbackT('mweb.giftCards.redeemError'));
    expect(screen.queryByTestId('found-card')).not.toBeInTheDocument();
  });
});
