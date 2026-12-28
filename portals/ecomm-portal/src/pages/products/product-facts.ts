import type { Translate } from '../../lib/translate';
import type { StoreProductRow } from './queries';

/** The names of the facts a product page does not state yet, in the order the editor asks for them. */
export const missingFactNames = (row: Pick<StoreProductRow, 'facts_missing'>, t: Translate): string =>
  row.facts_missing.map((key) => t(`ecommPortal.productFacts.${key}`)).join(', ');

/** "Complete", or how many facts are missing. */
export const factsSummary = (row: Pick<StoreProductRow, 'facts_missing'>, t: Translate): string =>
  row.facts_missing.length === 0
    ? t('ecommPortal.productFacts.complete')
    : t('ecommPortal.productFacts.incomplete', { count: row.facts_missing.length });
