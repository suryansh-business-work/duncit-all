import { SummaryRow } from '../SummaryPanel';
import type { StoreAppliedCombo } from '../../graphql/cart';
import { useMoney } from '../../lib/money';
import { useStoreT } from '../../i18n';

/** What each combo in the order takes off, by name. */
export function ComboSavings({ combos }: Readonly<{ combos: StoreAppliedCombo[] }>) {
  const { t } = useStoreT();
  const money = useMoney();
  return combos.map((combo) => (
    <SummaryRow key={combo.combo_id} label={t('ecommStore.combos.applied', { count: combo.times, vars: { name: combo.name } })} value={`-${money(combo.saving)}`} />
  ));
}
