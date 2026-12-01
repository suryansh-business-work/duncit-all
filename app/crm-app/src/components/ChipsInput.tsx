import { useMemo, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Input, Label, Text, XStack, YStack, useTheme } from 'tamagui';

import { IconButton } from '@/components/mobile/IconButton';
import { SelectChip } from '@/components/mobile/SelectChip';
import { MOBILE, RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';

export interface ChipsOption {
  value: string;
  label: string;
}

interface Props {
  label: string;
  value: readonly string[];
  onChange: (value: string[]) => void;
  /** What can be picked; typing narrows it. */
  options: readonly ChipsOption[];
  /** Typed text that is not an option is kept too. */
  free?: boolean;
  /** One value only: picking another replaces it. */
  single?: boolean;
  placeholder?: string;
  hint?: string;
  error?: string;
  disabled?: boolean;
  testID: string;
}

/** The same value whatever its letter case, as the server cleans tags. */
const sameText = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** How many matches show at once; typing finds the rest. */
const SHOWN = 12;

/** One picked value; pressing it takes it out. */
function PickedChip({
  label,
  onRemove,
  testID,
}: Readonly<{ label: string; onRemove: () => void; testID: string }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <XStack
      role="button"
      aria-label={t('crmApp.wa.removeValue', { vars: { value: label } })}
      onPress={onRemove}
      alignItems="center"
      gap="$1"
      minHeight={36}
      paddingHorizontal="$3"
      borderRadius={RADII.pill}
      backgroundColor="$primarySoft"
      hitSlop={6}
      testID={testID}
    >
      <Text color="$onPrimarySoft" fontSize="$3" fontWeight="600">
        {label}
      </Text>
      <MaterialIcons name="close" size={MOBILE.iconSm} color={theme.onPrimarySoft?.val} />
    </XStack>
  );
}

/**
 * Several values in one field (tags, groups, words): the picked ones as chips
 * that can be taken out, a box that finds or adds one, and the matches to tap.
 * The portal's Autocomplete on the phone.
 */
export function ChipsInput({
  label,
  value,
  onChange,
  options,
  free = false,
  single = false,
  placeholder,
  hint,
  error,
  disabled = false,
  testID,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const shown = useMemo(() => {
    const needle = typed.trim().toLowerCase();
    return options
      .filter((o) => !value.includes(o.value) && o.label.toLowerCase().includes(needle))
      .slice(0, SHOWN);
  }, [options, typed, value]);
  const labelOf = (item: string) => options.find((o) => o.value === item)?.label ?? item;

  const add = (item: string) => {
    setTyped('');
    const next = item.trim();
    if (!next || value.some((other) => sameText(other, next))) return;
    onChange(single ? [next] : [...value, next]);
  };
  // Text left in the box counts: a value should not be lost for not pressing Add.
  const keepTyped = () => {
    if (free && typed.trim()) add(typed);
  };

  return (
    <YStack gap="$2" opacity={disabled ? 0.5 : 1} testID={testID}>
      <Label fontWeight="600">{label}</Label>
      {value.length > 0 ? (
        <XStack flexWrap="wrap" gap="$2">
          {value.map((item) => (
            <PickedChip
              key={item}
              label={labelOf(item)}
              onRemove={() => {
                if (!disabled) onChange(value.filter((other) => other !== item));
              }}
              testID={`${testID}-picked-${item}`}
            />
          ))}
        </XStack>
      ) : null}
      <XStack alignItems="center" gap="$1">
        <Input
          flex={1}
          value={typed}
          onChangeText={setTyped}
          onSubmitEditing={keepTyped}
          onBlur={keepTyped}
          disabled={disabled}
          placeholder={placeholder}
          placeholderTextColor="$muted"
          aria-label={label}
          aria-invalid={Boolean(error)}
          borderColor={error ? '$danger' : '$inputBorder'}
          autoCorrect={false}
          testID={`${testID}-input`}
        />
        {free ? (
          <IconButton
            icon={{ name: 'add' }}
            label={t('crmApp.wa.addValue', { vars: { label } })}
            onPress={keepTyped}
            disabled={disabled || !typed.trim()}
            testID={`${testID}-add`}
          />
        ) : null}
      </XStack>
      {shown.length > 0 ? (
        <XStack flexWrap="wrap" gap="$2" role="radiogroup" aria-label={label}>
          {shown.map((option) => (
            <SelectChip
              key={option.value}
              label={option.label}
              selected={false}
              disabled={disabled}
              onPress={() => add(option.value)}
              testID={`${testID}-option-${option.value}`}
            />
          ))}
        </XStack>
      ) : null}
      {error ? (
        <Text color="$danger" fontSize="$2" role="alert" testID={`${testID}-error`}>
          {error}
        </Text>
      ) : null}
      {!error && hint ? (
        <Text color="$muted" fontSize="$2">
          {hint}
        </Text>
      ) : null}
    </YStack>
  );
}
