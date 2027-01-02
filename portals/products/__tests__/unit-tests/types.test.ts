import { describe, expect, it } from 'vitest';
import {
  blankProductForm,
  toFormValues,
  toSubmitInput,
} from '../../src/pages/inventory-page/inventory-product-page/types';

describe('inventory product form mappers', () => {
  it('returns the blank form when there is no product', () => {
    expect(toFormValues(null)).toEqual(blankProductForm);
    expect(toFormValues(undefined)).toBe(blankProductForm);
  });

  it('maps a loaded product into form values, slicing dates to yyyy-MM-dd', () => {
    const values = toFormValues({
      id: 'p1',
      product_name: 'Cold Brew',
      sku: 'cb-1',
      images: ['a.jpg'],
      tags: ['coffee'],
      expiry_date: '2026-05-20T10:00:00.000Z',
      manufacturing_date: null,
      inventory_count: 9,
      product_type: 'MERCHANDISE',
      unit_type: 'BOTTLE',
      status: 'DRAFT',
      visibility: 'INTERNAL',
      delivery_available: true,
    });
    expect(values.id).toBe('p1');
    expect(values.product_name).toBe('Cold Brew');
    expect(values.expiry_date).toBe('2026-05-20');
    expect(values.manufacturing_date).toBe('');
    expect(values.images).toEqual(['a.jpg']);
    expect(values.tags).toEqual(['coffee']);
    expect(values.inventory_count).toBe(9);
    expect(values.product_type).toBe('MERCHANDISE');
  });

  it('applies defaults for missing fields and non-array images/tags', () => {
    // An object with no product_name exercises the `?? ''` string fallbacks.
    const values = toFormValues({ images: 'not-array', tags: null });
    expect(values.product_name).toBe('');
    expect(values.images).toEqual([]);
    expect(values.tags).toEqual([]);
    expect(values.min_order_qty).toBe(1);
    expect(values.max_order_qty).toBe(100);
    expect(values.low_stock_alert).toBe(5);
    expect(values.product_type).toBe('CONSUMABLE');
    expect(values.status).toBe('ACTIVE');
    expect(values.pod_available).toBe(true);
    expect(values.delivery_available).toBe(false);
  });

  it('builds the submit input: strips id, upper-cases SKU, nulls empties, filters images', () => {
    const input = toSubmitInput({
      ...blankProductForm,
      id: 'p9',
      sku: '  cb-2 ',
      category_id: '',
      expiry_date: '',
      manufacturing_date: '2026-01-01',
      images: ['a.jpg', '', 'b.jpg'],
      pickup_location_id: 'wh1',
    });
    expect('id' in input).toBe(false);
    // `ownership` is read-only context, not a field of UpdateInventoryProductInput.
    expect('ownership' in input).toBe(false);
    expect(input.sku).toBe('CB-2');
    expect(input.category_id).toBeNull();
    expect(input.expiry_date).toBeNull();
    expect(input.manufacturing_date).toBe('2026-01-01');
    expect(input.images).toEqual(['a.jpg', 'b.jpg']);
    // A Duncit product still submits its warehouse.
    expect(input).toMatchObject({ pickup_location_id: 'wh1' });
  });

  it('maps a brand-owned product and never writes its warehouse back', () => {
    const values = toFormValues({ id: 'p1', ownership: 'BRAND', pickup_location_id: 'brand-wh' });
    expect(values.ownership).toBe('BRAND');
    const input = toSubmitInput(values);
    expect('pickup_location_id' in input).toBe(false);
    expect('ownership' in input).toBe(false);
  });

  it('defaults ownership to Duncit when the product does not report it', () => {
    expect(toFormValues({ id: 'p1' }).ownership).toBe('DUNCIT');
    expect(blankProductForm.ownership).toBe('DUNCIT');
  });

  // delivery_target is the switch that puts a product on the ShipRocket lane:
  // anything else and the checkout never rates the parcel from its warehouse.
  it('round-trips the delivery method and defaults it to hand-carried', () => {
    expect(toFormValues({ id: 'p1', delivery_target: 'SHIPROCKET' }).delivery_target).toBe('SHIPROCKET');
    expect(toFormValues({ id: 'p1' }).delivery_target).toBe('HOST');
    expect(blankProductForm.delivery_target).toBe('HOST');
  });

  it('round-trips the country of origin and importer, blank when the product has none', () => {
    const facts = { warranty_terms: '1 year on the motor', return_shipping: 'The seller pays' };
    expect(toSubmitInput(toFormValues({ id: 'p1', ...facts }))).toMatchObject(facts);
    expect(toFormValues({ id: 'p1' })).toMatchObject({ warranty_terms: '', return_shipping: '' });
    const values = toFormValues({ id: 'p1', country_of_origin: 'China', importer_details: 'Acme, Pune' });
    expect(values).toMatchObject({ country_of_origin: 'China', importer_details: 'Acme, Pune' });
    expect(toSubmitInput(values)).toMatchObject({ country_of_origin: 'China', importer_details: 'Acme, Pune' });
    expect(toFormValues({ id: 'p1' })).toMatchObject({ country_of_origin: '', importer_details: '' });
  });

  it('submits the delivery method for a Duncit product and withholds it for a brand one', () => {
    const duncit = toSubmitInput({
      ...blankProductForm,
      delivery_target: 'SHIPROCKET',
      pickup_location_id: 'wh1',
    });
    expect(duncit).toMatchObject({ delivery_target: 'SHIPROCKET', pickup_location_id: 'wh1' });

    // A brand product keeps the method it was listed with, alongside the brand
    // warehouse this form never lists.
    const brand = toSubmitInput({
      ...blankProductForm,
      ownership: 'BRAND',
      delivery_target: 'SHIPROCKET',
    });
    expect('delivery_target' in brand).toBe(false);
    expect('pickup_location_id' in brand).toBe(false);
  });

  it('submits a new brand-catalogue product against the brand, with its warehouse and delivery method', () => {
    const input = toSubmitInput({
      ...blankProductForm,
      ownership: 'BRAND',
      new_brand_id: 'b7',
      delivery_target: 'SHIPROCKET',
      pickup_location_id: 'brand-wh',
    });
    expect(input).toMatchObject({ brand_id: 'b7', delivery_target: 'SHIPROCKET', pickup_location_id: 'brand-wh' });
    expect('new_brand_id' in input).toBe(false);
    expect('ownership' in input).toBe(false);
  });
});
