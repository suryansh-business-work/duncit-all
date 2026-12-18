import { useCallback } from 'react';
import { VENUE_SMART_FLAGS, venuePosTableLabel } from '@duncit/utils';
import { YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';

import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { ChoiceChips } from './ChoiceChips';
import { SectionTitle } from './PosBits';
import { PosStates } from './PosStates';
import { VsPosTablesDocument } from './queries';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';

/** No table: a choice of its own. */
export const NO_TABLE = 'none';

interface Props {
  venueId: string;
  /** The picked table id, or NO_TABLE. */
  value: string;
  onChange: (tableId: string) => void;
}

/** "No table" and the venue's tables, each with its floor, seats and status; shown only while Tables is on. */
export function TablePicker({ venueId, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const request = usePosRequest();
  const on = isOn(VENUE_SMART_FLAGS.TABLES);
  const fetcher = useCallback(
    async () =>
      (await request(VsPosTablesDocument, { venue_id: venueId })).venueTables.tables.filter(
        (table) => table.active,
      ),
    [request, venueId],
  );
  const tables = usePosLoad(on ? fetcher : null, 'tables');
  if (!on) return null;
  return (
    <YStack gap={10}>
      <SectionTitle>{t('venueSmartPos.newBill.table')}</SectionTitle>
      <PosStates load={tables} testID="pos-tables">
        {(list) => (
          <ChoiceChips
            testID="pos-table"
            label={t('venueSmartPos.newBill.table')}
            choices={[{ value: NO_TABLE, label: t('venueSmartPos.newBill.noTable') }].concat(
              list.map((table) => ({ value: table.id, label: venuePosTableLabel(t, table) })),
            )}
            picked={[value]}
            onPick={onChange}
          />
        )}
      </PosStates>
    </YStack>
  );
}
