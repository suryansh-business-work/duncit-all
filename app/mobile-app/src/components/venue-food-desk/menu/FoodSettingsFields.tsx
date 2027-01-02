import type { ReactNode } from 'react';
import { Controller, useWatch, type Control } from 'react-hook-form';
import { YStack } from 'tamagui';
import {
  isFoodMenuEditable,
  type FoodMenuConfig,
  type FoodMenuFormValues,
  type FoodMenuVenue,
} from '@duncit/utils';

import { ToggleRow } from '@/components/ToggleRow';
import { useTranslation } from '@/hooks/useTranslation';
import { FoodMenuLicences } from './FoodMenuLicences';
import { FoodMenuOrdering } from './FoodMenuOrdering';
import { FoodMenuTables } from './FoodMenuTables';
import { FoodSettingsRows } from './FoodSettingsRows';

interface Props {
  control: Control<FoodMenuFormValues>;
  config: FoodMenuConfig;
  venue: FoodMenuVenue;
  /** The dish list, before approval — after it the dishes have the Food Menu to themselves. */
  dishes: ReactNode;
}

/**
 * Food Settings: whether the venue serves food, then (while it does) its
 * licences, QR ordering with its GST and the invoice GST number, and its
 * tables. The dishes are on the Food Menu, or here until the venue is approved.
 */
export function FoodSettingsFields({ control, config, venue, dishes }: Readonly<Props>) {
  const { t } = useTranslation();
  const offersFood = useWatch({ control, name: 'offers_food' });
  // Before approval the dishes sit in the same form, which then reads top to bottom.
  const rows = !dishes;
  const licences = <FoodMenuLicences control={control} titled={!rows} />;
  const ordering = (
    <FoodMenuOrdering
      control={control}
      config={config}
      savedGstin={venue.gstin ?? ''}
      approved={isFoodMenuEditable(venue)}
      titled={!rows}
    />
  );
  const tables = (
    <FoodMenuTables
      control={control}
      limit={config.food_table_limit}
      venueId={venue.id}
      venueName={venue.venue_name}
      hasSavedTables={(venue.food_tables ?? []).length > 0}
      titled={!rows}
    />
  );
  const sections = rows ? (
    <FoodSettingsRows control={control} licences={licences} ordering={ordering} tables={tables} />
  ) : (
    <YStack gap={12}>
      {licences}
      {dishes}
      {ordering}
      {tables}
    </YStack>
  );

  return (
    <YStack gap={16}>
      <Controller
        control={control}
        name="offers_food"
        render={({ field }) => (
          <ToggleRow
            testID="food-menu-offers-food"
            label={t('venueFoodOwner.menu.offersFood')}
            hint={t('venueFoodOwner.menu.offersFoodHint')}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      {offersFood ? sections : null}
    </YStack>
  );
}
