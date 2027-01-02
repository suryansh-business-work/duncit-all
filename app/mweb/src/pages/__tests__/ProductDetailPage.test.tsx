import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import ProductDetailPage, { PODS_FOR_PRODUCT } from '../ProductDetailPage';
import { PUBLIC_PRODUCT, PRODUCT_REVIEWS, PUBLIC_BRAND } from '../pod-details-page/queries';
import { CartProvider } from '../../components/cart/CartContext';
import { POD_SHOP_ORDERING } from '../../hooks/useShopOrdering';

const navigateMock = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return { ...actual, useNavigate: () => navigateMock };
});

const PRODUCT_ID = 'prod-1';

const fullProduct = {
  id: PRODUCT_ID,
  product_name: 'Yoga Mat',
  brand_id: 'brand-1',
  brand_name: 'FitCo',
  short_description: 'Short desc',
  description: 'A premium non-slip yoga mat.',
  image_url: 'https://img/base.jpg',
  images: ['https://img/base1.jpg', 'https://img/base2.jpg'],
  size_label: 'M',
  color: 'Blue',
  height_cm: 2,
  length_cm: 180,
  breadth_cm: 60,
  weight_kg: 1.2,
  unit_cost: 1499,
  mrp: 1799,
  expiry_date: '2027-01-31T00:00:00.000Z',
  return_window_days: 7,
  pod_shop_terms: {
    returnable: true,
    return_window_days: 7,
    ships: true,
    delivery_fee: 40,
    free_delivery_above: 500,
    country_of_origin: 'India',
    importer_details: '',
    warranty_terms: '',
    return_shipping: '',
    seller: {
      business_name: 'Acme Goods LLP',
      address: '1 Mill Road, Pune',
      gstin: '27ABCDE1234F1Z5',
      phone: '',
      email: 'care@acme.example',
      website: '',
    },
    grievance_officer: null,
  },
  variants: [
    {
      id: 'var-1',
      option_label: 'Blue / M',
      color: 'Blue',
      size_label: 'M',
      unit_cost: 1499,
      mrp: 1799,
      inventory_count: 10,
      images: ['https://img/var1.jpg'],
    },
    {
      id: 'var-2',
      option_label: 'Red / L',
      color: 'Red',
      size_label: 'L',
      unit_cost: 1999,
      mrp: null,
      inventory_count: 3,
      images: [],
    },
  ],
};

const reviewsMock = {
  request: { query: PRODUCT_REVIEWS, variables: { id: PRODUCT_ID } },
  result: {
    data: {
      productReviewSummary: { average_rating: 0, total: 0, star_counts: [] },
      productReviews: [],
    },
  },
};

const brandMock = {
  request: { query: PUBLIC_BRAND, variables: { id: 'brand-1' } },
  result: {
    data: {
      publicEcommBrand: {
        id: 'brand-1',
        brand_name: 'FitCo',
        logo_url: null,
        cover_image_url: null,
        tagline: 'Move better',
        description: 'Sports gear brand',
        website_url: null,
        instagram_url: null,
        product_categories: [],
        established_year: 2019,
        city: 'Pune',
        state: 'MH',
        approved_product_count: 12,
      },
    },
  },
};

/**
 * The page computes `productSpecs(product)` *before* its loading/error/null
 * guards, so it only renders when the product is already present. In real use
 * that is guaranteed by the cache-first fetch policy (navigated from a cached
 * browse list). We reproduce that here by pre-seeding the Apollo cache, which
 * makes useQuery return the product synchronously with loading=false.
 */
function renderPage(
  product: unknown,
  mocks: readonly unknown[],
  pods: unknown[] = [],
  podsMocks?: readonly unknown[],
) {
  // Apollo 4 dropped the addTypename option; the cache normalises the same way
  // the mocks are written.
  const cache = new InMemoryCache();
  cache.writeQuery({
    query: PUBLIC_PRODUCT,
    variables: { id: PRODUCT_ID },
    data: { publicInventoryProduct: product },
  });
  const podsMock = {
    request: { query: PODS_FOR_PRODUCT, variables: { id: PRODUCT_ID } },
    result: { data: { podsForProduct: pods } },
  };
  return render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }}
      mocks={[...mocks, ...(podsMocks ?? [podsMock, podsMock])] as never}
      cache={cache}
    >
      <CartProvider>
        <MemoryRouter initialEntries={[`/product/${PRODUCT_ID}`]}>
          <Routes>
            <Route path="/product/:productId" element={<ProductDetailPage />} />
          </Routes>
        </MemoryRouter>
      </CartProvider>
    </MockedProvider>,
  );
}

beforeEach(() => localStorage.clear());

describe('ProductDetailPage', () => {
  it('renders the populated product with price, specs, brand and variants', async () => {
    renderPage(fullProduct, [reviewsMock]);
    expect(await screen.findByText('Yoga Mat')).toBeInTheDocument();
    // Selected (first) variant price 1499 formatted as rupees
    expect(screen.getByText('₹1,499')).toBeInTheDocument();
    // Variant chips
    expect(screen.getByText('Blue / M')).toBeInTheDocument();
    expect(screen.getByText('Red / L')).toBeInTheDocument();
    // Brand over the name, MRP beside the price, and the three rows told before paying.
    expect(screen.getByTestId('product-detail-brand-name')).toHaveTextContent('FitCo');
    expect(screen.getByTestId('product-detail-mrp')).toHaveTextContent('MRP ₹1,799');
    expect(screen.getByTestId('product-fact-delivery')).toHaveTextContent('Delivery');
    expect(screen.getByTestId('product-fact-return')).toHaveTextContent('7 day return');
    expect(screen.getByTestId('product-fact-seller')).toHaveTextContent('Sold by FitCo');
    // Who sells it and where it is from, as on record.
    expect(screen.getByTestId('product-seller-seller')).toHaveTextContent('Acme Goods LLP');
    expect(screen.getByTestId('product-seller-countryOfOrigin')).toHaveTextContent('India');
    // Description
    expect(screen.getByText('A premium non-slip yoga mat.')).toBeInTheDocument();
    // Spec rows
    expect(screen.getByText('Size')).toBeInTheDocument();
    expect(screen.getByText('Dimensions')).toBeInTheDocument();
    expect(screen.getByText('180 × 60 × 2 cm')).toBeInTheDocument();
    // What a buyer is told before paying.
    expect(screen.getByText('Best before')).toBeInTheDocument();
    expect(screen.getByText('Returns')).toBeInTheDocument();
    // Browse-only notice — once the pod lookup has come back empty.
    expect(await screen.findByText(/purchased from a pod's shop/i)).toBeInTheDocument();
  });

  it('swaps price when another variant chip is clicked', async () => {
    renderPage(fullProduct, [reviewsMock]);
    await screen.findByText('Yoga Mat');
    fireEvent.click(screen.getByText('Red / L'));
    expect(await screen.findByText('₹1,999')).toBeInTheDocument();
  });

  it('opens the image lightbox when a product image is clicked', async () => {
    renderPage(fullProduct, [reviewsMock]);
    await screen.findByText('Yoga Mat');
    const imgs = screen.getAllByRole('img', { name: 'Yoga Mat' });
    fireEvent.click(imgs[0]);
    expect(await screen.findByLabelText('Moment preview')).toBeInTheDocument();
  });

  it('opens the brand dialog from the seller row', async () => {
    renderPage(fullProduct, [reviewsMock, brandMock]);
    await screen.findByText('Yoga Mat');
    fireEvent.click(screen.getByTestId('product-fact-about-brand'));
    expect(await screen.findByText('Sports gear brand')).toBeInTheDocument();
  });

  it('opens the brand dialog from the "by" pill', async () => {
    renderPage(fullProduct, [reviewsMock, brandMock]);
    await screen.findByText('Yoga Mat');
    expect(screen.getByTestId('product-detail-brand')).toHaveTextContent('by FitCo');
    fireEvent.click(screen.getByTestId('product-detail-brand'));
    expect(await screen.findByText('Sports gear brand')).toBeInTheDocument();
  });

  it('navigates back when the back button is clicked', async () => {
    renderPage(fullProduct, [reviewsMock]);
    await screen.findByText('Yoga Mat');
    fireEvent.click(screen.getByRole('button', { name: /go back/i }));
    expect(navigateMock).toHaveBeenCalledWith(-1);
  });

  it('falls back to base images, product unit_cost and placeholder text when there are no variants', async () => {
    const noVariant = {
      ...fullProduct,
      variants: [],
      description: '',
      short_description: '',
      brand_id: null,
    };
    renderPage(noVariant, [reviewsMock]);
    await screen.findByText('Yoga Mat');
    // no variants => base product unit_cost 1499
    expect(screen.getByText('₹1,499')).toBeInTheDocument();
    // empty description falls back to placeholder
    expect(screen.getByText(/no description provided/i)).toBeInTheDocument();
    // base images (2) are rendered rather than a variant image
    expect(screen.getAllByRole('img', { name: 'Yoga Mat' })).toHaveLength(2);
    // The seller is named with no brand page to open (brand_id null).
    expect(screen.getByTestId('product-fact-seller')).toHaveTextContent('Sold by FitCo');
    expect(screen.queryByTestId('product-fact-about-brand')).not.toBeInTheDocument();
    // The pill still names the brand, with nothing to open.
    const pill = screen.getByTestId('product-detail-brand');
    expect(pill).toHaveTextContent('by FitCo');
    expect(pill).not.toHaveAttribute('role', 'button');
  });

  it('uses short_description when description is empty', async () => {
    const shortOnly = {
      ...fullProduct,
      variants: [],
      description: '',
      short_description: 'Just a short one',
    };
    renderPage(shortOnly, [reviewsMock]);
    await screen.findByText('Yoga Mat');
    expect(screen.getByText('Just a short one')).toBeInTheDocument();
  });

  it('adds the product to the cart via the cheapest stocking pod', async () => {
    renderPage(
      { ...fullProduct, variants: [] },
      [reviewsMock],
      [
        {
          pod_id: 'podA',
          pod_title: 'A',
          club_slug: 'ca',
          product_name: 'Yoga Mat',
          unit_cost: 1600,
          available_count: 5,
          free_delivery_above: null,
          image_url: 'https://img/a.jpg',
        },
        {
          pod_id: 'podB',
          pod_title: 'B',
          club_slug: 'cb',
          product_name: 'Yoga Mat',
          unit_cost: 1499,
          available_count: 8,
          free_delivery_above: 2000,
          image_url: 'https://img/b.jpg',
        },
      ],
    );
    await screen.findByText('Yoga Mat');
    const add = await screen.findByTestId('product-add-to-cart');
    expect(add).toHaveTextContent('Add to cart · ₹1,499');
    fireEvent.click(screen.getByTestId('product-qty-more'));
    fireEvent.click(screen.getByTestId('product-qty-less'));
    expect(screen.getByTestId('product-qty')).toHaveTextContent('1');
    fireEvent.click(add);

    // Persists to the cart via the cheapest pod (podB, ₹1499).
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('mweb_cart_lines') ?? '[]');
      expect(stored).toHaveLength(1);
      expect(stored[0]).toMatchObject({
        pod_id: 'podB',
        product_id: PRODUCT_ID,
        unit_cost: 1499,
        quantity: 1,
      });
    });
    // The badge on the cart button follows, and the bar is ready for one more.
    expect(screen.getByTestId('product-detail-cart')).toHaveAccessibleName('Open cart, 1 items');
    expect(screen.getByTestId('product-qty')).toHaveTextContent('1');
  });

  it('sends a buyer holding all the stock to the cart', async () => {
    localStorage.setItem(
      'mweb_cart_lines',
      JSON.stringify([{ pod_id: 'podB', pod_title: 'B', club_slug: 'cb', product_id: PRODUCT_ID, variant_id: '', variant_label: '', product_name: 'Yoga Mat', image_url: '', unit_cost: 1499, quantity: 1, max_quantity: 1 }]),
    );
    renderPage({ ...fullProduct, variants: [] }, [reviewsMock], [
      { pod_id: 'podB', pod_title: 'B', club_slug: 'cb', product_name: 'Yoga Mat', unit_cost: 1499, available_count: 1, free_delivery_above: null, image_url: '' },
    ]);
    const cta = await screen.findByTestId('product-add-to-cart');
    await waitFor(() => expect(cta).toHaveTextContent('Go to cart'));
    fireEvent.click(cta);
    expect(navigateMock).toHaveBeenCalledWith('/cart');
    fireEvent.click(screen.getByTestId('product-detail-cart'));
    expect(navigateMock).toHaveBeenLastCalledWith('/cart');
  });

  it('is view only while ordering is not open', async () => {
    const closed = {
      request: { query: POD_SHOP_ORDERING },
      result: { data: { podShopOrdering: { __typename: 'PodShopOrdering', open: false, closed_product_ids: [] } } },
    };
    renderPage({ ...fullProduct, variants: [] }, [reviewsMock, closed], [
      { pod_id: 'podB', pod_title: 'B', club_slug: 'cb', product_name: 'Yoga Mat', unit_cost: 1499, available_count: 4, free_delivery_above: null, image_url: '' },
    ]);
    const cta = await screen.findByTestId('product-add-to-cart');
    await waitFor(() => expect(cta).toHaveTextContent('Coming soon'));
    expect(cta).toBeDisabled();
    expect(screen.getByTestId('product-detail-coming-soon')).toHaveTextContent('Ordering opens soon.');
  });

  it('says the pod lookup failed (not "no pod") and retries it into a buyable product', async () => {
    const podsRequest = { query: PODS_FOR_PRODUCT, variables: { id: PRODUCT_ID } };
    const stocking = {
      pod_id: 'podB',
      pod_title: 'B',
      club_slug: 'cb',
      product_name: 'Yoga Mat',
      unit_cost: 1499,
      available_count: 8,
      free_delivery_above: null,
      image_url: 'https://img/b.jpg',
    };
    renderPage({ ...fullProduct, variants: [] }, [reviewsMock], [], [
      { request: podsRequest, error: new Error('offline') },
      { request: podsRequest, result: { data: { podsForProduct: [stocking] } } },
    ]);
    expect(
      await screen.findByText('Could not check which pods stock this product.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('product-detail-no-pod')).toBeNull();

    fireEvent.click(screen.getByTestId('product-detail-pods-error-retry'));
    expect(await screen.findByTestId('product-add-to-cart')).toBeEnabled();
    expect(screen.queryByTestId('product-detail-pods-error')).toBeNull();
  });

  it('shares the product page from the round button on the photo', async () => {
    const share = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    renderPage(fullProduct, [reviewsMock]);
    await screen.findByText('Yoga Mat');
    fireEvent.click(screen.getByTestId('product-detail-share'));
    await waitFor(() =>
      expect(share).toHaveBeenCalledWith({
        title: 'Yoga Mat',
        text: 'Yoga Mat',
        url: `${window.location.origin}/product/${PRODUCT_ID}`,
      }),
    );
    Reflect.deleteProperty(navigator, 'share');
  });

  it('draws no gallery for a product with no photo at all', async () => {
    renderPage({ ...fullProduct, variants: [], images: [], image_url: '' }, [reviewsMock]);
    await screen.findByText('Yoga Mat');
    expect(screen.queryByTestId('product-gallery')).not.toBeInTheDocument();
  });

  it('adds the picked variant as its own cart line', async () => {
    renderPage(fullProduct, [reviewsMock], [
      { pod_id: 'podB', pod_title: 'B', club_slug: 'cb', product_name: 'Yoga Mat', unit_cost: 1499, available_count: 4, free_delivery_above: null, image_url: '' },
    ]);
    fireEvent.click(await screen.findByTestId('product-add-to-cart'));
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('mweb_cart_lines') ?? '[]');
      expect(stored).toEqual([expect.objectContaining({ pod_id: 'podB', variant_id: 'var-1', quantity: 1 })]);
    });
  });

  it('strikes no MRP beside a variant that has none of its own', async () => {
    renderPage(fullProduct, [reviewsMock]);
    await screen.findByText('Yoga Mat');
    fireEvent.click(screen.getByTestId('variant-var-2'));
    expect(screen.getByTestId('product-detail-price')).toHaveTextContent('₹1,999');
    expect(screen.queryByTestId('product-detail-mrp')).not.toBeInTheDocument();
  });
});
