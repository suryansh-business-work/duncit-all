import { Text, YStack } from 'tamagui';
import { toVenueTableAutomationInput } from '@duncit/forms/schemas';
import { VENUE_TABLE_AUTOMATIONS, type VenueTableAutomationKey } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { ToggleRow } from '@/components/ToggleRow';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

import { ActionError } from '../devices/LoadStates';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import { SaveVenueSmartTableDocument } from './queries';
import type { TableDetail } from './useTableDetail';

/**
 * What the table does on its own: send a paid order to the kitchen, let guests
 * call staff from its QR, ask for cleaning. Each switch saves at once.
 */
export function TableAutomations({
  table,
  onSaved,
}: Readonly<{ table: TableDetail; onSaved: () => Promise<void> }>) {
  const { t } = useTranslation();
  const action = useVenueSmartAction('tableAutomations', t('venueSmartFloor.automations.failed'));

  const save = (key: VenueTableAutomationKey, on: boolean) =>
    action.run(async () => {
      const input = toVenueTableAutomationInput(table, key, on);
      await graphqlRequest(SaveVenueSmartTableDocument, { input }, { auth: true });
      await onSaved();
    });

  return (
    <SurfaceCard testID="table-automations" gap={12}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('venueSmartFloor.automations.heading')}
      </Text>
      {VENUE_TABLE_AUTOMATIONS.map(({ key, label, hint }, index) => (
        <YStack
          key={key}
          testID={`table-automation-${key}-row`}
          borderTopWidth={index === 0 ? 0 : 1}
          borderTopColor="$cardBorder"
          paddingTop={index === 0 ? 0 : 12}
        >
          <ToggleRow
            testID={`table-automation-${key}`}
            label={t(label)}
            hint={t(hint)}
            value={table.automations[key]}
            disabled={action.busy}
            onChange={(on) => void save(key, on)}
          />
        </YStack>
      ))}
      <ActionError message={action.error} testID="table-automations-error" />
    </SurfaceCard>
  );
}
