import { act, fireEvent, screen } from '@testing-library/react-native';

import { PodShop } from '@/components/details/PodShop';
import { PodShopProductRow } from '@/components/details/PodShopProductRow';
import type { ComponentProps } from 'react';
import type { PodDetail } from '@/hooks/useDetails';
import { renderWithProviders } from '@/utils/test-utils';

const mockOrdering = { open: true, closed_product_ids: [] as string[] };
jest.mock('@/hooks/useShopOrdering', () => ({ useShopOrdering: () => mockOrdering }));
// Reviews load their own data and have their own tests.
jest.mock('@/components/details/ProductReviews', () => ({ ProductReviews: () => null }));
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: jest.fn(async () => ({
    publicInventoryProduct: {
      id: 'b',
      product_name: 'Item b',
      images: [],
      image_url: '',
      unit_cost: 100,
    },
  })),
}));

const request = (id: string) => ({
  product_id: id,
  product_name: `Item ${id}`,
  image_url: '',
  images: [],
  unit_cost: 100,
  available_count: 5,
  quantity: 5,
  total_cost: 500,
});

const pod = {
  products_enabled: true,
  product_requests: [request('a'), request('b')],
} as unknown as PodDetail;

const render = (selected: Record<string, number> = {}) => {
  const onSelectionChange = jest.fn();
  renderWithProviders(
    <PodShop pod={pod} selectedProducts={selected} onSelectionChange={onSelectionChange} />,
  );
  return onSelectionChange;
};

afterEach(() => {
  mockOrdering.open = true;
  mockOrdering.closed_product_ids = [];
});

describe('PodShop while ordering is not open', () => {
  it('says "Coming soon" and offers no add control', () => {
    mockOrdering.open = false;
    render();
    expect(screen.getByTestId('pod-shop-status')).toHaveTextContent('Coming soon');
    expect(screen.getByTestId('pod-shop-soon-note')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-shop-soon-a')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-shop-add-a')).toBeNull();
  });

  it('lets what was already picked come out', () => {
    mockOrdering.open = false;
    const onSelectionChange = render({ a: 1 });
    fireEvent.press(screen.getByTestId('pod-shop-dec-a'));
    expect(onSelectionChange).toHaveBeenCalledWith({});
  });

  it('holds only the closed product while the shop is open', () => {
    mockOrdering.closed_product_ids = ['b'];
    render();
    expect(screen.queryByTestId('pod-shop-soon-note')).toBeNull();
    expect(screen.getByTestId('pod-shop-add-a')).toBeOnTheScreen();
    expect(screen.queryByTestId('pod-shop-add-b')).toBeNull();
  });

  it('opens a held product in the sheet as view only', async () => {
    mockOrdering.closed_product_ids = ['b'];
    render();
    await act(async () => {
      fireEvent.press(screen.getByTestId('pod-shop-info-b'));
    });
    expect(await screen.findByTestId('product-detail-name')).toHaveTextContent('Item b');
    expect(screen.queryByTestId('product-detail-add')).toBeNull();
  });
});

describe('a product row that is not told about ordering', () => {
  it('treats ordering as open and lets the member add from stock', () => {
    const onUpdate = jest.fn();
    renderWithProviders(
      <PodShopProductRow
        product={request('a') as unknown as ComponentProps<typeof PodShopProductRow>['product']}
        quantity={0}
        onUpdate={onUpdate}
        onInfo={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('pod-shop-soon-a')).toBeNull();
    fireEvent.press(screen.getByTestId('pod-shop-add-a'));
    expect(onUpdate).toHaveBeenCalledWith('a', 1);
  });
});
