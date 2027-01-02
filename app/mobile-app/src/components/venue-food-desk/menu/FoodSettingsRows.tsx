import type { ReactNode } from 'react';
import { useFormState, useWatch, type Control } from 'react-hook-form';
import { YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { parseFoodTables, type FoodMenuFormValues } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { FoodSectionRow } from './FoodSectionRow';

interface Props {
  control: Control<FoodMenuFormValues>;
  licences: ReactNode;
  ordering: ReactNode;
  tables: ReactNode;
}

/** Food Settings as a list: licences, ordering and tables, each saying where it stands. */
export function FoodSettingsRows({ control, licences, ordering, tables }: Readonly<Props>) {
  const { t } = useTranslation();
  const held = useWatch({ control, name: 'food_licences' });
  const ordersOn = useWatch({ control, name: 'food_ordering.enabled' });
  const typed = useWatch({ control, name: 'food_tables' });
  const { errors } = useFormState({ control });
  const count = parseFoodTables(typed).length;
  const licenceNames = [
    held.fssai_number ? t('venueFoodOwner.licences.fssaiDocument') : '',
    held.liquor_licence_number ? t('venueFoodOwner.licences.liquorDocument') : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const tableCount =
    count === 1
      ? t('venueFoodOwner.tables.countOne')
      : t('venueFoodOwner.tables.countMany', { vars: { count } });

  return (
    <YStack backgroundColor="$surface" borderRadius={radii.lg} paddingHorizontal={spacing.md}>
      <FoodSectionRow
        testID="food-row-licences"
        icon="verified"
        title={t('venueFoodOwner.licences.title')}
        summary={licenceNames}
        invalid={Boolean(errors.food_licences)}
        divided={false}
      >
        {licences}
      </FoodSectionRow>
      <FoodSectionRow
        testID="food-row-ordering"
        icon="payments"
        title={t('venueFoodOwner.menu.orderingTitle')}
        summary={t(ordersOn ? 'venueFoodOwner.menu.orderingOn' : 'venueFoodOwner.menu.orderingOff')}
        invalid={Boolean(errors.food_ordering ?? errors.gstin)}
        divided
      >
        {ordering}
      </FoodSectionRow>
      <FoodSectionRow
        testID="food-row-tables"
        icon="qr-code-2"
        title={t('venueFoodOwner.tables.title')}
        summary={tableCount}
        invalid={Boolean(errors.food_tables)}
        divided
      >
        {tables}
      </FoodSectionRow>
    </YStack>
  );
}
