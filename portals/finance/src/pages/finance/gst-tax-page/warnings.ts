import type { GstPaymentType } from '@duncit/gql-types';
import type { useTranslation } from '@duncit/app-settings';
import type { GstSetupRow } from './queries';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The types billed as Duncit's own supply, so charged only while Duncit is registered. */
const NEEDS_REGISTRATION: ReadonlySet<GstPaymentType> = new Set(['POD_BOOKING', 'SHOP_PRODUCT', 'DELIVERY_FEE']);

const typeName = (t: Translate, type: GstPaymentType) => t(`finance.gstSetup.types.${type}.name`);

/** Every government rule the saved setup breaks, as a sentence each. */
export function gstWarnings(setup: GstSetupRow, t: Translate): string[] {
  const on = setup.types.filter((row) => row.enabled);
  const warnings: string[] = [];
  const blocked = on.filter((row) => NEEDS_REGISTRATION.has(row.type));
  if (!setup.registered && blocked.length > 0) {
    const types = blocked.map((row) => typeName(t, row.type)).join(', ');
    warnings.push(t('finance.gstSetup.warnings.notRegistered', { vars: { types } }));
  }
  if (setup.registered && !setup.gstin) warnings.push(t('finance.gstSetup.warnings.noGstin'));
  const rated = [
    ...on.map((row) => ({ name: typeName(t, row.type), rate: row.rate })),
    ...[...setup.event_rates, ...setup.shop_rates].map((row) => ({ name: row.label, rate: row.rate })),
  ];
  for (const { name, rate } of rated) {
    if (!setup.valid_slabs.includes(rate)) warnings.push(t('finance.gstSetup.warnings.slab', { vars: { name, rate } }));
  }
  // Two rows may share a name and a rate: one sentence says it for both.
  return [...new Set(warnings)];
}
