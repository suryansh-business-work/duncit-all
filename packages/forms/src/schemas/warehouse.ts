import { z } from 'zod';
import { PHONE_NUMBER_IN, PINCODE, toDigits } from '@duncit/regex';

import { zodRules } from '../zodRules';

const { email, optionalText, requiredText } = zodRules;

/**
 * A brand's pickup address (BrandPickupLocation) — the Partner app's Brand
 * Settings and the native Brand Studio alike. A pickup address is a ShipRocket
 * pickup address, so the form asks for exactly what ShipRocket's own "add pickup
 * address" does and refuses what it would: a name of at most 36 characters, a
 * ten-digit mobile, a street line of at least ten characters and a six-digit PIN.
 * The server holds a save to the same rules.
 */
export const warehouseSchema = z.object({
  nickname: requiredText('Address nickname', 2, 36),
  contact_name: requiredText('Contact name', 2, 80),
  phone: z
    .string()
    .trim()
    .refine((value) => PHONE_NUMBER_IN.test(toDigits(value).slice(-10)), 'Phone must be a valid 10-digit mobile number'),
  email: email('Email'),
  address_line1: requiredText('Address line 1', 10, 160),
  address_line2: optionalText('Address line 2', 160),
  city: requiredText('City', 3, 80),
  state: requiredText('State', 2, 80),
  pincode: z.string().trim().regex(PINCODE, 'Enter a valid 6-digit pincode'),
  country: requiredText('Country', 2, 60),
  is_default: z.boolean(),
});

/** The form's values: BrandPickupLocationInput minus the server-forced owner_kind / brand_id. */
export interface WarehouseFormValues {
  nickname: string;
  contact_name: string;
  phone: string;
  email: string;
  address_line1: string;
  address_line2: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  is_default: boolean;
}

export const emptyWarehouseValues: WarehouseFormValues = {
  nickname: '',
  contact_name: '',
  phone: '',
  email: '',
  address_line1: '',
  address_line2: '',
  city: '',
  state: '',
  pincode: '',
  country: 'India',
  is_default: false,
};

/** A saved pickup address as the server sends it — any text part may be missing. */
export type WarehouseSource = {
  [K in Exclude<keyof WarehouseFormValues, 'is_default'>]?: string | null;
} & { is_default?: boolean | null };

/**
 * Variables for `saveMyBrandPickupLocation`. BrandPickupLocationInput.owner_kind
 * is non-null on the server (which forces BRAND for partner saves anyway), so it
 * must always be sent or the mutation fails GraphQL validation.
 */
export function toSaveWarehouseVariables(brandId: string, id: string | null, values: WarehouseFormValues) {
  return { brand_doc_id: brandId, id, input: { ...values, owner_kind: 'BRAND' as const } };
}

/** Prefill the form from an existing pickup address (or the empty defaults). */
export function warehouseToValues(warehouse?: WarehouseSource | null): WarehouseFormValues {
  if (!warehouse) return { ...emptyWarehouseValues };
  return {
    nickname: warehouse.nickname ?? '',
    contact_name: warehouse.contact_name ?? '',
    phone: warehouse.phone ?? '',
    email: warehouse.email ?? '',
    address_line1: warehouse.address_line1 ?? '',
    address_line2: warehouse.address_line2 ?? '',
    city: warehouse.city ?? '',
    state: warehouse.state ?? '',
    pincode: warehouse.pincode ?? '',
    country: warehouse.country || 'India',
    is_default: Boolean(warehouse.is_default),
  };
}
