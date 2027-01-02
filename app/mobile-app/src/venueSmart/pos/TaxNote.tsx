import { useCallback } from 'react';
import { venuePosTaxText } from '@duncit/utils';
import { Text } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';

import { SectionTitle } from './PosBits';
import { VsPosTaxDocument } from './settingsQueries';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';

/** The GST the venue's counter bills are priced with. It is set once, in the food menu's settings. */
export function TaxNote({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const fetcher = useCallback(
    async () => (await request(VsPosTaxDocument, { venue_id: venueId })).venuePosMenu,
    [request, venueId],
  );
  const tax = usePosLoad(fetcher, 'settingsTax').data;
  if (!tax) return null;
  return (
    <SurfaceCard gap={4} testID="pos-settings-tax">
      <SectionTitle>{t('venueSmartPos.tax.title')}</SectionTitle>
      <Text fontSize={15} color="$color">
        {venuePosTaxText(t, tax.tax_mode, tax.gst_pct)}
      </Text>
      <Text fontSize={13} color="$muted">
        {t('venueSmartPos.tax.hint')}
      </Text>
    </SurfaceCard>
  );
}
