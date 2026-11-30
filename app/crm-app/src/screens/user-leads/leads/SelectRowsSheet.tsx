import { Text } from 'tamagui';
import { toWaRowRange } from '@duncit/forms/schemas';
import type { WaRowRange } from '@duncit/utils';

import { WaRowRangeForm } from '@/forms/wa-row-range';
import { useTranslation } from '@/hooks/useTranslation';
import { LeadListSheet } from '@/screens/leads/LeadListSheet';

interface Props {
  /** How many rows the view has. */
  total: number;
  onClose: () => void;
  onSelect: (range: WaRowRange) => void;
}

/** Picks rows From to To of the view, however far the list has been scrolled. */
export function SelectRowsSheet({ total, onClose, onSelect }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <LeadListSheet open title={t('crmWaLeads.rows.title')} onClose={onClose} testID="wa-rows-sheet">
      <Text color="$muted">{t('crmWaLeads.rows.hint', { count: total })}</Text>
      <WaRowRangeForm total={total} onSubmit={(values) => onSelect(toWaRowRange(values))} />
    </LeadListSheet>
  );
}
