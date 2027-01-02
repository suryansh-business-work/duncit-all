import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react-native';
import {
  EMPTY_LISTING_CATEGORY,
  emptyListingValues,
  emptyVariant,
  productToValues,
} from '@duncit/forms/schemas';

import { PICKUP, PRODUCT } from '@/components/brand-products/__mocks__/brandProduct';
import { PreviewStep } from '@/components/brand-products/editor/PreviewStep';
import { useListingForm } from '@/components/brand-products/editor/useListingForm';
import { PackageType, ProductListingDeliveryTarget } from '@/generated/graphql/graphql';
import {
  BrandProductReviewsDocument,
  BrandProductsDocument,
  MobileCommissionGstTermsDocument,
  MobileProductGstRatesDocument,
  ModerateProductContentDocument,
  SubmitProductListingDocument,
  UpdateProductListingDocument,
} from '@/graphql/brand-products';
import { MyBrandWarehousesDocument } from '@/graphql/brand-warehouses';
import { BrandProductEditorScreen } from '@/screens/BrandProductEditorScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders, TestProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockNavigation = {
  canGoBack: () => true,
  goBack: jest.fn(),
  navigate: jest.fn(),
  popTo: jest.fn(),
};
let mockParams: { brandId: string; productId?: string };
let mockFocus: () => void = () => undefined;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => ({ params: mockParams }),
  useFocusEffect: (run: () => void) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useEffect } = require('react');
    mockFocus = run;
    useEffect(run, [run]);
  },
}));
// The upload, the slider and the category pickers have their own suites.
let mockUploaded: (url: string) => void;
let mockUploadError: string | undefined;
const mockPick = jest.fn().mockResolvedValue(undefined);
jest.mock('@/hooks/useMediaUpload', () => ({
  useMediaUpload: (_folder: string, uploaded: (url: string) => void) => {
    mockUploaded = uploaded;
    return {
      uploading: false,
      pending: null,
      error: mockUploadError,
      pick: mockPick,
      confirm: jest.fn(),
      cancel: jest.fn(),
    };
  },
}));
jest.mock('@/hooks/useUploadSettings', () => ({ useUploadSettings: () => null }));
jest.mock('@/components/media-crop/MediaCropDialog', () => ({ MediaCropDialog: () => null }));
jest.mock('@/components/AppSlider', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: T } = require('react-native');
  return {
    AppSlider: (props: { testID: string; onValueChange: (value: number[]) => void }) => (
      <>
        <T testID={props.testID} onPress={() => props.onValueChange([22])} />
        <T testID={`${props.testID}-untouched`} onPress={() => props.onValueChange([])} />
      </>
    ),
  };
});
jest.mock('@/components/pod-ideas/CategoryCascadeField', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: T } = require('react-native');
  return {
    CategoryCascadeField: (props: {
      idPrefix: string;
      value: { sub_category_id: string };
      onChange: (scope: object, labels: object) => void;
    }) => (
      <T
        testID={props.idPrefix}
        onPress={() =>
          props.onChange(
            { super_category_id: 's', category_id: 'c', sub_category_id: 'dogs' },
            {
              super_category_name: 'Pets',
              category_name: 'Supplies',
              sub_category_name: 'Dogs',
            },
          )
        }
      >
        {props.value.sub_category_id}
      </T>
    ),
  };
});

const mockRequest = graphqlRequest as jest.Mock;
type Vars = Record<string, unknown>;
type Handler = (vars: Vars) => unknown;
let handlers: Map<unknown, Handler>;
let pickups: (typeof PICKUP)[];
let product: Record<string, unknown>;
const calls = (doc: unknown) => mockRequest.mock.calls.filter(([sent]) => sent === doc);
const fail = (message: string) => () => {
  throw new Error(message);
};
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = (name: string, text: string) =>
  fireEvent.changeText(screen.getByTestId(`field-${name}`), text);
const next = async (step: number) => {
  press('listing-next');
  expect(await screen.findByTestId(`listing-step-${step}`)).toBeTruthy();
};
const DESCRIPTION = 'A soft cotton collar for small dogs.';
const gstTerms = (onTop: boolean) => () => ({
  commissionGstTerms: { charged: true, on_top: onTop, rate_pct: 18 },
});

const financeRates = (rates: number[]) => () => ({
  publicFinanceSettings: { product_gst_rates: rates },
});

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { brandId: 'b1' };
  mockUploadError = undefined;
  pickups = [PICKUP];
  product = PRODUCT;
  handlers = new Map<unknown, Handler>([
    [MyBrandWarehousesDocument, () => ({ myBrandPickupLocations: pickups })],
    [BrandProductsDocument, () => ({ myProductListings: [product] })],
    [
      BrandProductReviewsDocument,
      () => ({ productReviews: [], productReviewSummary: { total: 0, average_rating: 0 } }),
    ],
    [
      ModerateProductContentDocument,
      () => ({ moderateProductContent: { allowed: true, violations: [] } }),
    ],
    [SubmitProductListingDocument, () => ({ submitProductListing: PRODUCT })],
    [UpdateProductListingDocument, () => ({ updateMyProductListing: PRODUCT })],
    [MobileCommissionGstTermsDocument, gstTerms(true)],
    [MobileProductGstRatesDocument, financeRates([0, 5, 18, 40])],
  ]);
  mockRequest.mockImplementation((doc: unknown, vars: Vars) => {
    const handler = handlers.get(doc);
    return handler
      ? Promise.resolve().then(() => handler(vars))
      : Promise.reject(new Error('unexpected operation'));
  });
});

/** Opens a saved listing's editor on one of its steps. */
const edit = async (step = 0) => {
  mockParams = { brandId: 'b1', productId: 'p1' };
  renderWithProviders(<BrandProductEditorScreen />);
  await screen.findByTestId('listing-step-0');
  for (let at = 1; at <= step; at += 1) await next(at);
};

describe('the product’s GST rate', () => {
  it('is picked from the rates Finance has set', async () => {
    await edit(1);
    expect(await screen.findByTestId('listing-gst-40')).toBeTruthy();
    expect(screen.queryByTestId('listing-gst-28')).toBeNull();
  });

  it('keeps a saved rate Finance no longer lists', async () => {
    product = { ...PRODUCT, tax_percent: 12 };
    await edit(1);
    expect(await screen.findByTestId('listing-gst-40')).toBeTruthy();
    expect(screen.getByTestId('listing-gst-12')).toBeTruthy();
  });

  it('is picked from the built-in rates when Finance’s cannot be read', async () => {
    handlers.set(MobileProductGstRatesDocument, fail('Server down'));
    await edit(1);
    await waitFor(() => expect(calls(MobileProductGstRatesDocument)).toHaveLength(1));
    expect(screen.getByTestId('listing-gst-28')).toBeTruthy();
    expect(screen.queryByTestId('listing-gst-40')).toBeNull();
  });
});

describe('GST on the commission', () => {
  it('is said to be inside the commission when Finance keeps it there', async () => {
    handlers.set(MobileCommissionGstTermsDocument, gstTerms(false));
    await edit(3);
    expect(await screen.findByTestId('listing-commission-gst')).toHaveTextContent(
      /18% is included in Duncit’s commission/,
    );
  });

  it('is not claimed at all when the terms cannot be read', async () => {
    handlers.set(MobileCommissionGstTermsDocument, fail('Server down'));
    await edit(3);
    await waitFor(() => expect(calls(MobileCommissionGstTermsDocument)).toHaveLength(1));
    expect(screen.queryByTestId('listing-commission-gst')).toBeNull();
  });
});

describe('a new product', () => {
  it('is walked step by step, refused where something is missing, and sent', async () => {
    renderWithProviders(<BrandProductEditorScreen />);
    expect(screen.getByTestId('brand-product-editor-screen-title')).toHaveTextContent(
      'New product',
    );
    expect(calls(BrandProductsDocument)).toHaveLength(0);
    expect(screen.getByTestId('listing-bar')).toBeTruthy();
    expect(screen.getByTestId('listing-back')).toBeDisabled();

    // Category: a blank row is refused, then every pick re-checks it.
    press('listing-next');
    expect(await screen.findByTestId('listing-category-0-error')).toBeTruthy();
    press('listing-category-0');
    await waitFor(() => {
      if (screen.queryByTestId('listing-category-0-error')) throw new Error('still refused');
    });
    press('listing-category-add');
    expect(screen.getByTestId('listing-category-1')).toBeTruthy();
    press('listing-category-1-remove');
    expect(screen.queryByTestId('listing-category-0-remove')).toBeNull();
    await next(1);

    // Product: name, parcel by preset, and what is asked of the whole product.
    press('listing-next');
    expect(await screen.findByText('Product title is too short')).toBeTruthy();
    type('product_name', 'Cotton collar');
    press('listing-parcel-preset-treat-box');
    expect(Number(screen.getByTestId('field-weight_kg').props.value)).toBeGreaterThan(0);
    expect(screen.getByTestId('listing-parcel-preset-treat-box').props['aria-checked']).toBe(true);
    expect(screen.getByTestId('listing-parcel-preset-toy-box').props['aria-checked']).toBe(false);
    press('listing-package-type-POLYBAG');
    type('hsn_code', '42a01');
    expect(screen.getByTestId('field-hsn_code').props.value).toBe('4201');
    press('listing-gst-5');
    await next(2);

    // Variants: the open one says what it still needs.
    press('listing-next');
    expect(await screen.findByTestId('listing-variant-0-images-error')).toBeTruthy();
    press('listing-variant-0-images-pick');
    expect(mockPick).toHaveBeenCalledWith(5, ['images']);
    act(() => mockUploaded('https://cdn.example.com/a.png'));
    act(() => mockUploaded('https://cdn.example.com/b.png'));
    act(() => mockUploaded('https://cdn.example.com/b.png'));
    press('listing-variant-0-images-0-remove');
    expect(screen.queryByTestId('listing-variant-0-images-1')).toBeNull();
    type('variants.0.description', DESCRIPTION);
    type('variants.0.unit_cost', '499');
    type('variants.0.inventory_count', '0');
    type('variants.0.sku', 'col-1');
    expect(screen.getByTestId('field-variants.0.sku').props.value).toBe('COL-1');
    press('listing-next');
    expect(await screen.findByTestId('listing-variants-error')).toHaveTextContent(/at least 1/);
    type('variants.0.inventory_count', '7');
    await next(3);

    // Commission.
    expect(await screen.findByTestId('listing-commission-gst')).toHaveTextContent(
      /18% is charged on top of Duncit’s commission/,
    );
    press('listing-commission');
    expect(screen.getByTestId('listing-commission-label')).toHaveTextContent(/22%/);
    press('listing-commission-untouched');
    expect(screen.getByTestId('listing-commission-label')).toHaveTextContent(/22%/);
    await next(4);

    // Delivery.
    press('listing-next');
    expect(await screen.findByTestId('listing-pickup-error')).toBeTruthy();
    press('listing-delivery-SHIPROCKET');
    press('listing-pickup-trigger');
    press('listing-pickup-option-w1');
    expect(screen.getByTestId('listing-pickup-trigger')).toHaveTextContent(/Main store — Pune/);
    expect(screen.getByTestId('listing-pickup-hint')).toBeOnTheScreen();
    await next(5);

    // Preview, then the AI check and the save.
    const preview = screen.getByTestId('listing-preview');
    expect(screen.getByTestId('listing-step-count')).toHaveTextContent('Step 6 of 6');
    // A photo's corner is 4px at most.
    expect(screen.getByTestId('listing-preview-image')).toHaveStyle({ borderRadius: 4 });
    expect(preview).toHaveTextContent(/Pets › Supplies › Dogs/);
    expect(preview).toHaveTextContent(/Default/);
    expect(preview).toHaveTextContent(/₹499/);
    expect(preview).toHaveTextContent(/from Main store \(Pune\)/);
    expect(preview).toHaveTextContent(/No free-delivery offer/);
    expect(screen.getByTestId('listing-submit')).toHaveTextContent('Submit for approval');
    press('listing-submit');
    await waitFor(() =>
      expect(mockNavigation.popTo).toHaveBeenCalledWith('BrandProducts', {
        brandId: 'b1',
        notice: 'submitted',
      }),
    );
    expect(calls(SubmitProductListingDocument)[0][1].input).toMatchObject({
      brand_id: 'b1',
      product_name: 'Cotton collar',
      package_type: PackageType.Polybag,
      hsn_code: '4201',
      tax_percent: 5,
      commission_pct: 22,
      delivery_target: ProductListingDeliveryTarget.Shiprocket,
      pickup_location_id: 'w1',
      free_delivery_above: null,
    });
    expect(calls(ModerateProductContentDocument)[0][1].input).toMatchObject({
      image_urls: ['https://cdn.example.com/b.png'],
    });
  });

  it('shows why a picture could not be uploaded', async () => {
    mockUploadError = 'Too large';
    await edit(2);
    expect(screen.getByTestId('listing-variant-0-images-error')).toHaveTextContent('Too large');
  });
});

describe('options and variants', () => {
  const addValue = (row: number, value: string) => {
    type(`listing-option-${row}-draft`, value);
    press(`listing-option-${row}-add`);
  };

  it('makes one variant per combination, a moment after the options change', async () => {
    jest.useFakeTimers();
    try {
      product = {
        ...PRODUCT,
        options: [],
        variants: [{ ...PRODUCT.variants[0], option_values: [], option_label: 'One' }],
      };
      await edit(2);
      expect(screen.getByTestId('field-variants.0.option_label').props.value).toBe('One');
      expect(screen.getByTestId('listing-variant-0-remove')).toBeDisabled();
      press('listing-options-header');
      press('listing-option-add');
      // Still without a name and a value: the variants are left alone.
      act(() => jest.advanceTimersByTime(400));
      expect(screen.getByTestId('field-variants.0.option_label').props.value).toBe('One');
      type('options.0.name', 'Size');
      expect(screen.getByTestId('listing-option-0-add')).toBeDisabled();
      addValue(0, ' S ');
      addValue(0, 'S');
      type('listing-option-0-draft', 'L');
      fireEvent(screen.getByTestId('field-listing-option-0-draft'), 'submitEditing');
      expect(screen.getByTestId('listing-variants-0')).toHaveTextContent('One');
      act(() => jest.advanceTimersByTime(400));
      expect(screen.getByTestId('listing-variants-0')).toHaveTextContent('S');
      expect(screen.getByTestId('listing-variants-1')).toHaveTextContent('L');
      press('listing-variants-1');
      expect(screen.getByTestId('listing-variant-1')).toHaveTextContent(/Size: L/);
      // One value fewer: the open variant is gone, so the last one left opens.
      press('listing-option-0-value-L');
      act(() => jest.advanceTimersByTime(400));
      expect(screen.queryByTestId('listing-variants-1')).toBeNull();
      expect(screen.getByTestId('listing-variant-0')).toHaveTextContent(/Size: S/);
      press('listing-option-0-remove');
      act(() => jest.advanceTimersByTime(400));
      expect(screen.queryByTestId('listing-option-0')).toBeNull();
      expect(screen.getByTestId('listing-variants-0')).toHaveTextContent('S');
    } finally {
      jest.useRealTimers();
    }
  });

  it('adds a variant by hand, opens the one that is wrong, and removes it', async () => {
    await edit(2);
    press('listing-variant-add');
    expect(screen.getByTestId('listing-variants-1')).toHaveTextContent('Variant 2');
    expect(screen.getByTestId('listing-variant-1')).toBeTruthy();
    press('listing-variants-0');
    press('listing-next');
    // The first is fine: the second is what needs work.
    expect(await screen.findByTestId('listing-variant-1')).toBeTruthy();
    expect(await screen.findByTestId('listing-variant-1-images-error')).toBeTruthy();
    press('listing-variant-1-remove');
    expect(screen.getByTestId('listing-variant-0')).toBeTruthy();
    expect(screen.queryByTestId('listing-variants-1')).toBeNull();
  });

  it('lets a variant pack in a parcel of its own, and warns when the box bills heavier', async () => {
    await edit(2);
    press('listing-variant-0-parcel-fold-header');
    type('variants.0.weight_kg', '0.1');
    type('variants.0.length_cm', '60');
    type('variants.0.breadth_cm', '50');
    type('variants.0.height_cm', '40');
    expect(screen.getByTestId('listing-variant-0-parcel-box-heavier')).toBeTruthy();
    press('listing-variant-0-parcel-preset-treat-box');
    expect(screen.getByTestId('field-variants.0.length_cm').props.value).not.toBe('60');
    expect(screen.queryByTestId('listing-fragile')).toBeNull();
  });
});

describe('delivery', () => {
  it('names why a pickup address cannot be used, and opens the page to add one', async () => {
    pickups = [
      { ...PICKUP, id: 'w2', nickname: 'New shed', review_status: 'PENDING' },
      { ...PICKUP, id: 'w3', nickname: 'Old shed', is_active: false },
    ];
    await edit(4);
    expect(await screen.findByTestId('listing-pickup-warning')).toHaveTextContent(/approved yet/);
    press('listing-pickup-trigger');
    expect(screen.getByTestId('listing-pickup-option-w2')).toHaveTextContent(/awaiting approval/);
    press('listing-open-pickups');
    expect(mockNavigation.navigate).toHaveBeenCalledWith('BrandWarehouses', { brandId: 'b1' });
    // Back with an approved address: the warning goes.
    pickups = [PICKUP];
    act(() => mockFocus());
    await waitFor(() => {
      if (screen.queryByTestId('listing-pickup-warning')) throw new Error('still warning');
    });
  });

  it('says when the brand has no address, or they cannot load', async () => {
    pickups = [];
    await edit(4);
    expect(await screen.findByTestId('listing-pickup-warning')).toHaveTextContent(
      /no pickup addresses yet/,
    );
    screen.unmount();
    handlers.set(MyBrandWarehousesDocument, fail('Server down'));
    await edit(4);
    expect(screen.getByTestId('listing-pickups-error')).toHaveTextContent(/Server down/);
    expect(screen.queryByTestId('listing-pickup-warning')).toBeNull();
    // The preview still reads, without the address.
    await next(5);
    expect(screen.getByTestId('listing-preview')).toHaveTextContent(/Delivery: ShipRocket/);
    press('listing-back');
    handlers.set(MyBrandWarehousesDocument, () => ({ myBrandPickupLocations: [PICKUP] }));
    press('listing-pickups-error-retry');
    await waitFor(() => {
      if (screen.queryByTestId('listing-pickups-error')) throw new Error('still failing');
    });
  });
});

describe('a saved product', () => {
  it('opens filled in, with its reviews, and is saved over', async () => {
    product = { ...PRODUCT, free_delivery_above: 999 };
    await edit(5);
    expect(screen.getByTestId('brand-product-editor-screen-title')).toHaveTextContent(
      'Cotton collar',
    );
    // Under the editor there is no sheet title, so the card keeps its heading.
    expect(
      within(screen.getByTestId('product-reviews')).getByText('Ratings & reviews'),
    ).toBeTruthy();
    expect(screen.getByTestId('listing-preview')).toHaveTextContent(/orders of ₹999 or more/);
    expect(screen.getByTestId('listing-submit')).toHaveTextContent('Update listing');
    press('listing-submit');
    await waitFor(() =>
      expect(mockNavigation.popTo).toHaveBeenCalledWith('BrandProducts', {
        brandId: 'b1',
        notice: 'updated',
      }),
    );
    expect(calls(UpdateProductListingDocument)[0][1]).toMatchObject({
      id: 'p1',
      input: { brand_id: 'b1', product_name: 'Cotton collar', free_delivery_above: 999 },
    });
    expect(calls(SubmitProductListingDocument)).toHaveLength(0);
  });

  it('previews a blank listing without inventing anything', () => {
    renderWithProviders(
      <PreviewStep
        values={{
          ...emptyListingValues,
          categories: [EMPTY_LISTING_CATEGORY],
          variants: [{ ...emptyVariant }],
        }}
        pickups={[]}
      />,
    );
    const preview = screen.getByTestId('listing-preview');
    expect(preview).toHaveTextContent(/Product preview/);
    expect(preview).toHaveTextContent(/Category/);
    expect(preview).toHaveTextContent(/₹0 · 0 in stock/);
    expect(preview).toHaveTextContent(/0 × 0 × 0 cm/);
  });

  it('names a listing it is given without a title for what the page does', async () => {
    product = { ...PRODUCT, product_name: null };
    await edit();
    expect(screen.getByTestId('brand-product-editor-screen-title')).toHaveTextContent(
      'Edit product',
    );
  });

  it('opens the first step and variant that is wrong when a submit is refused', async () => {
    const onSaved = jest.fn();
    const { result } = renderHook(() => useListingForm({ brandId: 'b1', product: null, onSaved }), {
      wrapper: TestProviders,
    });
    act(() => {
      result.current.form.reset({
        ...productToValues(PRODUCT),
        variants: [productToValues(PRODUCT).variants[0]!, { ...emptyVariant }],
      });
      result.current.jumpTo(5);
    });
    await act(() => result.current.submit());
    expect([result.current.step, result.current.variant]).toEqual([2, 1]);
    // Wrong before the variants: that step opens, on the variant already open.
    act(() => {
      result.current.form.reset({ ...productToValues(PRODUCT), product_name: '' });
      result.current.jumpTo(5);
    });
    await act(() => result.current.submit());
    expect([result.current.step, result.current.variant]).toEqual([1, 1]);
    expect(mockRequest).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('says when it is not one of the brand’s, and retries a failed load', async () => {
    handlers.set(BrandProductsDocument, fail('Server down'));
    mockParams = { brandId: 'b1', productId: 'gone' };
    renderWithProviders(<BrandProductEditorScreen />);
    expect(await screen.findByTestId('brand-product-error')).toHaveTextContent(/Server down/);
    handlers.set(BrandProductsDocument, () => ({ myProductListings: [PRODUCT] }));
    press('brand-product-retry');
    expect(await screen.findByTestId('brand-product-empty')).toBeTruthy();
    expect(screen.getByTestId('brand-product-editor-screen-title')).toHaveTextContent(
      'Edit product',
    );
  });
});

describe('the AI check', () => {
  const finding = (field: string, message: string) => ({ field, message, type: 'TEXT' });
  const flag = (...violations: object[]) =>
    handlers.set(ModerateProductContentDocument, () => ({
      moderateProductContent: { allowed: false, violations },
    }));

  it('explains itself', async () => {
    await edit(5);
    press('listing-ai-info');
    expect(screen.getByTestId('listing-ai-dialog')).toHaveTextContent(/community guidelines/);
    press('listing-ai-close');
    await waitFor(() => {
      if (screen.queryByTestId('listing-ai-dialog')) throw new Error('still open');
    });
  });

  it('says it is reading, then puts each finding on the field it belongs to', async () => {
    let answer = (_result: unknown): void => undefined;
    handlers.set(
      ModerateProductContentDocument,
      () => new Promise((resolve) => (answer = resolve)),
    );
    await edit(5);
    press('listing-submit');
    expect(await screen.findByTestId('listing-ai-checking')).toBeTruthy();
    expect(screen.getByTestId('listing-back')).toBeDisabled();
    await act(async () =>
      answer({
        moderateProductContent: {
          allowed: false,
          violations: [
            finding('variants.0.description', 'Medical claim'),
            finding('image', 'Unsafe picture'),
          ],
        },
      }),
    );
    expect(await screen.findByTestId('moderation-blocked-dialog')).toHaveTextContent(
      /Medical claim/,
    );
    expect(calls(UpdateProductListingDocument)).toHaveLength(0);
    press('moderation-fix-variants.0.description-0');
    expect(screen.getByTestId('listing-step-2')).toBeTruthy();
    expect(screen.getAllByText('Medical claim').length).toBeGreaterThan(0);
  });

  it('opens the product step for its name, and closes the list', async () => {
    flag(finding('product_name', 'Misleading name'));
    await edit(5);
    press('listing-submit');
    await screen.findByTestId('moderation-blocked-dialog');
    press('moderation-blocked-close');
    await waitFor(() => {
      if (screen.queryByTestId('moderation-blocked-dialog')) throw new Error('still open');
    });
    expect(screen.getByTestId('listing-step-1')).toBeTruthy();
    expect(within(screen.getByTestId('listing-step-1')).getByText('Misleading name')).toBeTruthy();
  });

  it('keeps the listing and says why when the server refuses it', async () => {
    handlers.set(UpdateProductListingDocument, fail('Pickup address was removed'));
    await edit(5);
    press('listing-submit');
    expect(await screen.findByTestId('listing-error')).toHaveTextContent(
      'Pickup address was removed',
    );
    expect(mockNavigation.popTo).not.toHaveBeenCalled();
    expect(screen.getByTestId('listing-submit')).not.toBeDisabled();
  });
});
