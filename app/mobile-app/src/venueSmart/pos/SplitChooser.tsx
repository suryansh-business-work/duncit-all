import { MaterialIcons } from '@expo/vector-icons';
import { posFirstShare } from '@duncit/venue-food/pos';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { Text, XStack, YStack } from 'tamagui';

import { FormTextField } from '@/components/FormTextField';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { ChoiceChips, type Choice } from './ChoiceChips';
import { money } from './money';
import { SectionTitle } from './PosBits';
import type { Split, SplitBy } from './useSplit';

type Item = Split['items'][number];

/** One item to pick for this guest; one another payment covers says so and stays unpicked. */
function ItemRow({
  item: { line, taken },
  picked,
  onToggle,
}: Readonly<{ item: Item; picked: boolean; onToggle: () => void }>) {
  const { t } = useTranslation();
  const { primary, muted } = useThemeColors();
  const label = t('venueSmartPos.bill.line', { vars: { qty: line.qty, name: line.name } });
  const side = taken ? t('venueSmartPos.pay.itemTaken') : money(line.line_paise);
  return (
    <XStack
      testID={`pos-pay-item-${line.id}`}
      role="checkbox"
      aria-checked={picked}
      aria-disabled={taken}
      aria-label={`${label}, ${side}`}
      tabIndex={0}
      onPress={taken ? undefined : onToggle}
      pressStyle={PRESS_STYLE.control}
      opacity={taken ? 0.5 : 1}
      alignItems="center"
      gap={12}
      minHeight={52}
      paddingHorizontal={12}
      borderRadius={16}
      borderWidth={1}
      borderColor={picked ? '$primary' : '$cardBorder'}
      backgroundColor="$surface"
    >
      <MaterialIcons
        name={picked ? 'check-box' : 'check-box-outline-blank'}
        size={24}
        color={picked ? primary : muted}
      />
      <Text flex={1} fontSize={16} fontWeight="600" color="$color">
        {label}
      </Text>
      <Text fontSize={15} color="$muted">
        {side}
      </Text>
    </XStack>
  );
}

function ItemPicker({ split }: Readonly<{ split: Split }>) {
  const { t } = useTranslation();
  return (
    <YStack gap={8} role="group" aria-label={t('venueSmartPos.pay.items')} testID="pos-pay-items">
      <SectionTitle>{t('venueSmartPos.pay.items')}</SectionTitle>
      {split.items.map((item) => (
        <ItemRow
          key={item.line.id}
          item={item}
          picked={split.picked.includes(item.line.id)}
          onToggle={() => split.toggle(item.line.id)}
        />
      ))}
      {split.picked.length === 0 ? (
        <Text testID="pos-pay-items-none" fontSize={14} color="$muted">
          {t('venueSmartPos.pay.pickItem')}
        </Text>
      ) : null}
    </YStack>
  );
}

/** Split the bill: all at once, an equal share, an amount typed in, or the items this guest had. */
export function SplitChooser({ split, due }: Readonly<{ split: Split; due: number }>) {
  const { t } = useTranslation();
  const choices: Choice<SplitBy>[] = [
    { value: 'all', label: t('venueSmartPos.pay.all') },
    ...split.shares.map((count): Choice<SplitBy> => ({
      value: `${count}`,
      label: t('venueSmartPos.pay.share', {
        vars: { count, amount: money(posFirstShare(due, count)) },
      }),
    })),
  ];
  if (split.byItem) choices.push({ value: 'items', label: t('venueSmartPos.pay.byItem') });
  choices.push({ value: 'other', label: t('venueSmartPos.pay.other') });
  return (
    <YStack gap={12}>
      <YStack gap={8}>
        <SectionTitle>{t('venueSmartPos.pay.split')}</SectionTitle>
        <ChoiceChips
          testID="pos-pay-share"
          label={t('venueSmartPos.pay.split')}
          choices={choices}
          picked={[split.by]}
          onPick={split.setBy}
        />
      </YStack>
      {split.by === 'other' ? (
        <FormTextField
          control={split.form.control}
          name="amount"
          label={t('venueSmartPos.pay.amount')}
          keyboardType="number-pad"
          digitsOnly
          required
        />
      ) : null}
      {split.by === 'items' ? <ItemPicker split={split} /> : null}
    </YStack>
  );
}
