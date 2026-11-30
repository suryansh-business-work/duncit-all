import { useMemo, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Input, Label, Text, XStack, YStack, useTheme } from 'tamagui';

import type { ChoiceOption } from '@/components/ChoiceField';
import { MOBILE, RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';

interface Props {
  label: string;
  value: string;
  options: readonly ChoiceOption[];
  onChange: (value: string) => void;
  testID: string;
}

const SEARCH_FROM = 12;

function OptionRow({
  option,
  selected,
  onPress,
  testID,
}: Readonly<{ option: ChoiceOption; selected: boolean; onPress: () => void; testID: string }>) {
  const theme = useTheme();
  return (
    <XStack
      accessible
      role="radio"
      aria-checked={selected}
      aria-label={option.label}
      onPress={onPress}
      minHeight={MOBILE.touch}
      alignItems="center"
      gap="$3"
      pressStyle={{ backgroundColor: '$soft' }}
      testID={testID}
    >
      <MaterialIcons
        name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
        size={MOBILE.iconSm}
        color={selected ? theme.primary?.val : theme.muted?.val}
      />
      <Text flex={1}>{option.label}</Text>
    </XStack>
  );
}

/** One of a long list: the value on a row, the whole list (searchable) in a sheet — the portal's select. */
export function OptionPicker({ label, value, options, onChange, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const current = options.find((option) => option.value === value)?.label ?? value;
  const shown = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return options.filter((option) => option.label.toLowerCase().includes(needle));
  }, [filter, options]);
  const close = () => {
    setOpen(false);
    setFilter('');
  };
  return (
    <YStack gap="$1">
      <Label fontWeight="600">{label}</Label>
      <XStack
        role="button"
        aria-label={`${label}: ${current}`}
        aria-expanded={open}
        onPress={() => setOpen(true)}
        minHeight={MOBILE.touch}
        alignItems="center"
        gap="$2"
        borderWidth={1}
        borderColor="$inputBorder"
        borderRadius={RADII.sm}
        paddingHorizontal="$3"
        testID={testID}
      >
        <Text flex={1}>{current}</Text>
        <MaterialIcons name="arrow-drop-down" size={MOBILE.icon} color={theme.muted?.val} />
      </XStack>
      <TabSheet open={open} title={label} onClose={close} testID={`${testID}-sheet`}>
        {options.length > SEARCH_FROM ? (
          <Input
            value={filter}
            onChangeText={setFilter}
            placeholder={t('shell.table.search')}
            aria-label={t('shell.table.search')}
            placeholderTextColor="$muted"
            borderColor="$inputBorder"
            testID={`${testID}-search`}
          />
        ) : null}
        <YStack role="radiogroup" aria-label={label}>
          {shown.map((option) => (
            <OptionRow
              key={option.value}
              option={option}
              selected={option.value === value}
              onPress={() => {
                onChange(option.value);
                close();
              }}
              testID={`${testID}-${option.value}`}
            />
          ))}
        </YStack>
      </TabSheet>
    </YStack>
  );
}
