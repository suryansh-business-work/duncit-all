import { blankVariant, type VariantValues } from '../product.types';

/** How a product with two differences names them, and each version's two values: "Colour / Size", "Red / M". */
const SEPARATOR = ' / ';

export interface Axis {
  name: string;
  values: string[];
}

/** What the versions differ by, as the product keeps it. */
export const optionNameOf = (axes: readonly Axis[]) => axes.map((axis) => axis.name).join(SEPARATOR);

/** Every pairing of the values, the first one's slowest: Red / S, Red / M, Blue / S… */
const labelsOf = (axes: readonly Axis[]) => axes.reduce<string[]>((labels, axis) => (labels.length === 0 ? axis.values : labels.flatMap((label) => axis.values.map((value) => `${label}${SEPARATOR}${value}`))), []);

type Priced = Pick<VariantValues, 'price' | 'mrp'>;

/**
 * The versions still missing for these colours and sizes. Each starts with the
 * price and parcel of the version already there (or the product's own price),
 * and no stock: stock is counted, not copied.
 */
export function missingVariants(axes: readonly Axis[], current: readonly VariantValues[], product: Priced): VariantValues[] {
  const have = new Set(current.map((v) => v.option_label.trim().toLowerCase()));
  const like = current.at(0);
  const base = like ? { ...like, id: '', sku: '', stock: '', sale_price: '', images: [] } : { ...blankVariant(), price: product.price, mrp: product.mrp };
  return labelsOf(axes)
    .filter((label) => !have.has(label.toLowerCase()))
    .map((option_label) => ({ ...base, option_label }));
}

/** The names and values a product already has, to open the grid with. */
export function axesFrom(option: string, variants: readonly Pick<VariantValues, 'option_label'>[]): Axis[] {
  const names = option.split(SEPARATOR).map((name) => name.trim()).filter(Boolean);
  const rows = variants.map((v) => v.option_label.split(SEPARATOR).map((value) => value.trim()));
  if (names.length === 0 || names.length > 2 || rows.some((row) => row.length !== names.length)) return [];
  return names.map((name, index) => ({ name, values: [...new Set(rows.map((row) => row[index]).filter(Boolean))] }));
}
