import { toNumber } from '../../../../lib/format';

interface SaleUnit {
  price: string;
  sale_price: string;
}

interface SaleValues extends SaleUnit {
  variants: SaleUnit[];
  sale_starts_at: string;
  sale_ends_at: string;
}

export interface SaleIssue {
  path: (string | number)[];
  key: string;
}

const onSale = (unit: SaleUnit) => toNumber(unit.sale_price) > 0;
const tooHigh = (unit: SaleUnit) => onSale(unit) && toNumber(unit.sale_price) >= toNumber(unit.price);

/** What the server would refuse about a sale: a price that is no reduction, or no end after its start. */
export function saleIssues(values: SaleValues): SaleIssue[] {
  const units = values.variants.length
    ? values.variants.map((unit, index) => ({ unit, path: ['variants', index, 'sale_price'] }))
    : [{ unit: values, path: ['sale_price'] }];
  const issues: SaleIssue[] = units
    .filter(({ unit }) => tooHigh(unit))
    .map(({ path }) => ({ path, key: 'ecommPortal.productEditor.saleTooHigh' }));
  if (!units.some(({ unit }) => onSale(unit))) return issues;
  if (!values.sale_ends_at) issues.push({ path: ['sale_ends_at'], key: 'ecommPortal.productEditor.saleNeedsEnd' });
  else if (values.sale_starts_at && new Date(values.sale_starts_at) >= new Date(values.sale_ends_at)) {
    issues.push({ path: ['sale_ends_at'], key: 'ecommPortal.productEditor.saleEndsAfterStart' });
  }
  return issues;
}
