import { screen } from '@testing-library/react-native';

import { GiftCardStatus } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { GiftCardRedeemPanel, type GiftCardByCode } from '../GiftCardRedeemPanel';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const card = {
  code: 'DUNC-4K7P-92QX',
  scope_type: 'CATEGORY',
  scope_name: 'Sports',
  scope_category_id: 'spo',
  design_name: '',
  scope_image_url: '',
  initial_amount: 500,
  status: GiftCardStatus.Active,
  expires_at: '2099-01-01T00:00:00.000Z',
} as unknown as GiftCardByCode;

const hidden = { includeHiddenElements: true };

it("puts the looked-up card's code on the back, still under the foil", () => {
  renderWithProviders(<GiftCardRedeemPanel card={card} currency="₹" />);
  const code = screen.getByTestId('gift-card-scratch-code', hidden);
  expect(code).toHaveTextContent('DUNC-4K7P-92QX');
  expect(code.props['aria-hidden']).toBe(true);
  expect(screen.getByTestId('gift-card-foil', hidden)).toBeTruthy();
});
