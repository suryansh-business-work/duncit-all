import { useState } from 'react';
import { useFieldArray, type Control, type UseFormTrigger } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { blankFoodDish, type FoodMenuConfig, type FoodMenuFormValues } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { FoodDishCard } from './FoodDishCard';
import { FoodDishSheet } from './FoodDishSheet';

interface Props {
  control: Control<FoodMenuFormValues>;
  trigger: UseFormTrigger<FoodMenuFormValues>;
  config: FoodMenuConfig;
  currency: string;
}

/**
 * The Food Menu's dishes: one card each, opened in a sheet to edit, up to the
 * config's limit — or, with none yet, the empty line and "Add your first dish".
 * The native twin of @duncit/venue-food's FoodDishList.
 */
export function FoodMenuDishes({ control, trigger, config, currency }: Readonly<Props>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'food_menu' });
  const [editing, setEditing] = useState<{ index: number; isNew: boolean } | null>(null);
  const atLimit = fields.length >= config.food_menu_limit;
  const empty = fields.length === 0;

  const addDish = () => {
    append(blankFoodDish(config));
    setEditing({ index: fields.length, isNew: true });
  };

  const closeSheet = (discard: boolean) => {
    if (discard && editing) remove(editing.index);
    setEditing(null);
  };

  return (
    <YStack gap={12}>
      <Text role="heading" fontSize={15} fontWeight="700" color="$color">
        {t('venueFoodOwner.menu.dishes')}
      </Text>
      <Text fontSize={12} color="$muted">
        {t('venueFoodOwner.menu.dishesHint')}
      </Text>
      {empty ? (
        <Text role="status" fontSize={13} color="$muted" testID="food-menu-empty">
          {t('venueFoodOwner.menu.noDishes')}
        </Text>
      ) : null}
      {fields.map((row, index) => (
        <FoodDishCard
          key={row.id}
          control={control}
          index={index}
          config={config}
          currency={currency}
          onEdit={() => setEditing({ index, isNew: false })}
          onRemove={() => remove(index)}
        />
      ))}
      {atLimit ? (
        <Text role="status" fontSize={12} color="$muted">
          {t('venueFoodOwner.menu.menuLimit', { vars: { max: config.food_menu_limit } })}
        </Text>
      ) : null}
      <DuncitButton
        testID="food-menu-add"
        label={t(empty ? 'venueFoodOwner.menu.addFirstDish' : 'venueFoodOwner.menu.addDish')}
        variant="outline"
        disabled={atLimit}
        onPress={addDish}
      />
      <FoodDishSheet
        control={control}
        trigger={trigger}
        index={editing?.index ?? null}
        isNew={editing?.isNew ?? false}
        config={config}
        onClose={closeSheet}
      />
    </YStack>
  );
}
