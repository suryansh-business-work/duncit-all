import { useMemo, useState } from 'react';
import { Input, Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { EmptyState } from '@/components/EmptyState';
import { useTranslation } from '@/hooks/useTranslation';

import { ChoiceChips } from './ChoiceChips';
import type { MenuDish } from './dishForm';
import { money } from './money';

/** Every category: a choice of its own. */
const ALL = '';

interface TileProps {
  dish: MenuDish;
  /** How many of it are on the bill already. */
  count: number;
  onPick: (dish: MenuDish) => void;
}

function DishTile({ dish, count, onPick }: Readonly<TileProps>) {
  const { t } = useTranslation();
  const out = dish.sold_out || !dish.available;
  const price = money(dish.price_paise);
  return (
    <YStack
      testID={`pos-menu-${dish.id}`}
      role="button"
      aria-label={
        out
          ? t('venueSmartPos.menu.soldOutLabel', { vars: { name: dish.name } })
          : t('venueSmartPos.menu.addLabel', { vars: { name: dish.name, price } })
      }
      aria-disabled={out}
      tabIndex={0}
      onPress={out ? undefined : () => onPick(dish)}
      pressStyle={PRESS_STYLE.surface}
      opacity={out ? 0.5 : 1}
      width="48%"
      minHeight={88}
      padding={12}
      gap={6}
      borderRadius={16}
      borderWidth={count > 0 ? 2 : 1}
      borderColor={count > 0 ? '$primary' : '$cardBorder'}
      backgroundColor="$surface"
      justifyContent="space-between"
    >
      <Text fontSize={15} fontWeight="700" color="$color" numberOfLines={2}>
        {dish.name}
      </Text>
      <XStack justifyContent="space-between" alignItems="center">
        <Text fontSize={14} color="$muted">
          {out ? t('venueSmartPos.menu.soldOut') : price}
        </Text>
        {count > 0 ? (
          <Text
            testID={`pos-menu-${dish.id}-count`}
            fontSize={14}
            fontWeight="800"
            color="$primary"
          >
            {t('venueSmartPos.menu.count', { vars: { count } })}
          </Text>
        ) : null}
      </XStack>
    </YStack>
  );
}

interface Props {
  dishes: readonly MenuDish[];
  /** How many of each dish are on the bill, by dish id. */
  counts: ReadonlyMap<string, number>;
  onPick: (dish: MenuDish) => void;
}

/** The menu as big tiles, a category at a time, with a search box. */
export function MenuPicker({ dishes, counts, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const [category, setCategory] = useState(ALL);
  const [search, setSearch] = useState('');
  const categories = useMemo(() => [...new Set(dishes.map((dish) => dish.category))], [dishes]);
  const words = search.trim().toLowerCase();
  const shown = dishes.filter(
    (dish) =>
      (category === ALL || dish.category === category) &&
      (words === '' || dish.name.toLowerCase().includes(words)),
  );

  if (dishes.length === 0) {
    return (
      <EmptyState
        testID="pos-menu-empty"
        icon="restaurant-menu"
        title={t('venueSmartPos.menu.empty')}
        hint={t('venueSmartPos.menu.emptyHint')}
      />
    );
  }
  return (
    <YStack gap={12}>
      <Input
        testID="pos-menu-search"
        aria-label={t('venueSmartPos.menu.search')}
        placeholder={t('venueSmartPos.menu.search')}
        placeholderTextColor="$muted"
        value={search}
        onChangeText={setSearch}
        minHeight={48}
        borderRadius={999}
        paddingHorizontal={18}
        backgroundColor="$surface"
        borderColor="$cardBorder"
        color="$color"
      />
      {categories.length > 1 ? (
        <ChoiceChips
          testID="pos-menu-category"
          label={t('venueSmartPos.menu.categories')}
          choices={[{ value: ALL, label: t('venueSmartPos.menu.all') }].concat(
            categories.map((name) => ({ value: name, label: name })),
          )}
          picked={[category]}
          onPick={setCategory}
        />
      ) : null}
      {shown.length === 0 ? (
        <Text testID="pos-menu-none" fontSize={15} color="$muted">
          {t('venueSmartPos.menu.noMatch')}
        </Text>
      ) : (
        <XStack flexWrap="wrap" justifyContent="space-between" rowGap={12}>
          {shown.map((dish) => (
            <DishTile key={dish.id} dish={dish} count={counts.get(dish.id) ?? 0} onPick={onPick} />
          ))}
        </XStack>
      )}
    </YStack>
  );
}
