import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Input, Text, XStack, YStack } from 'tamagui';
import { layout } from '@duncit/auth-tokens';

import { FieldLabel } from '@/components/Field';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  label: string;
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  error?: string;
  max?: number;
  required?: boolean;
  testID: string;
}

/** Enter-to-add chip list backed by a string[] field; tap a chip to remove it. */
export function ChipArrayField({
  label,
  value,
  onChange,
  placeholder,
  error,
  max = 20,
  required,
  testID,
}: Readonly<Props>) {
  const [draft, setDraft] = useState('');
  const { onPrimary } = useThemeColors();
  const { t } = useTranslation();

  const commit = () => {
    const next = draft.trim();
    if (next && !value.includes(next) && value.length < max) {
      onChange([...value, next]);
    }
    setDraft('');
  };

  return (
    <YStack gap={6}>
      <FieldLabel label={label} required={required} testID={testID} />
      {value.length > 0 ? (
        <XStack gap={layout.chipGap} flexWrap="wrap">
          {value.map((tag) => (
            <XStack
              key={tag}
              testID={`${testID}-chip-${tag}`}
              tabIndex={0}
              hitSlop={6}
              role="button"
              aria-label={t('mweb.createPod.removeTag', { vars: { tag } })}
              onPress={() => onChange(value.filter((item) => item !== tag))}
              alignItems="center"
              gap={4}
              minHeight={layout.chipHeight}
              paddingHorizontal={12}
              borderRadius={999}
              backgroundColor="$primary"
              pressStyle={PRESS_STYLE.control}
            >
              <Text fontSize={13} fontWeight="600" color="$onPrimary">
                {tag}
              </Text>
              <MaterialIcons name="close" size={14} color={onPrimary} />
            </XStack>
          ))}
        </XStack>
      ) : null}
      <Input
        testID={`${testID}-input`}
        size="$4"
        backgroundColor="$surface"
        color="$color"
        placeholderTextColor="$muted"
        borderColor={error ? '$danger' : '$borderColor'}
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={commit}
        onBlur={commit}
        placeholder={placeholder ?? t('mweb.createPod.chipPlaceholder')}
        aria-label={label}
      />
      {error ? (
        <Text role="alert" testID={`${testID}-error`} fontSize={12} color="$danger">
          {error}
        </Text>
      ) : null}
    </YStack>
  );
}
