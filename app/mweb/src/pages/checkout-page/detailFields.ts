/** The billing address fields; an error in any of them flags the billing block. */
export const BILLING_ERROR_KEYS = ['line1', 'line2', 'landmark', 'city', 'state', 'pincode', 'country', 'billing_email'] as const;

/** Which fields each checkout sheet holds, in the order the rows are read. */
export const DETAIL_SHEET_FIELDS = {
  contact: ['full_name', 'email', 'phone_extension', 'phone_number', 'delivery_phone'],
  billing: BILLING_ERROR_KEYS,
  gst: ['gstin'],
} as const;

export type DetailSheet = keyof typeof DETAIL_SHEET_FIELDS;
