import { Text } from 'tamagui';
import { toRowRange } from '@duncit/forms/schemas';
import type { RowRange } from '@duncit/utils';

import { WaRowRangeForm } from '@/forms/wa-row-range';
import { useTranslation } from '@/hooks/useTranslation';
import { LeadListSheet } from '@/screens/leads/LeadListSheet';

interface Props {
  /** How many rows the view has. */
  total: number;
  onClose: () => void;
  onSelect: (range: RowRange) => void;
}

/** Picks rows From to To of the view, however far the list has been scrolled. */
export function SelectRowsSheet({ total, onClose, onSelect }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <LeadListSheet open title={t('shell.rowRange.title')} onClose={onClose} testID="wa-rows-sheet">
      <Text color="$muted">{t('shell.rowRange.hint', { count: total })}</Text>
      <WaRowRangeForm total={total} onSubmit={(values) => onSelect(toRowRange(values))} />
    </LeadListSheet>
  );
}
