import { useRef } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Input, Text, XStack, YStack } from 'tamagui';

import { SectionHeader } from '@/components/SectionHeader';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { PodPlaceCharge } from './create-pod.types';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { newPlaceCharge } from '@duncit/utils';

interface Props {
  value: PodPlaceCharge[];
  onChange: (next: PodPlaceCharge[]) => void;
  /** What these charges are for, under the heading. */
  helperText?: string;
}

const inputStyle = {
  size: '$4',
  backgroundColor: '$surface',
  color: '$color',
  placeholderTextColor: '$muted',
  borderColor: '$borderColor',
} as const;

const PAYERS = [
  { mandatory: true, id: 'everyone', copy: 'mweb.createPod.chargeEveryone' },
  { mandatory: false, id: 'if-used', copy: 'mweb.createPod.chargeOnlyIfUsed' },
] as const;

/** Venue-side charges (entry, table, etc.), each said to be for every guest or
 * only for those who use it. mWeb twin: create-pod/fields/PlaceChargesField. */
export function PlaceChargesField({ value, onChange, helperText }: Readonly<Props>) {
  const { primary, danger, muted } = useThemeColors();
  const { t } = useTranslation();
  const chargeLabel = t('mweb.createPod.chargeLabel');
  const chargeAmount = t('mweb.createPod.chargeAmount');
  const chargeNote = t('mweb.createPod.chargeNote');
  // Stable per-row keys (the rows have no id) so edits don't remount inputs and
  // a middle-removal can't shuffle the wrong row — never the array index (S6479).
  const keys = useRef<string[]>([]);
  const seq = useRef(0);
  while (keys.current.length < value.length) {
    seq.current += 1;
    keys.current.push(`charge-${seq.current}`);
  }
  const update = (idx: number, patch: Partial<PodPlaceCharge>) =>
    onChange(value.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  const add = () => onChange([...value, newPlaceCharge()]);
  const remove = (idx: number) => {
    keys.current.splice(idx, 1);
    onChange(value.filter((_, i) => i !== idx));
  };

  return (
    <YStack gap={12}>
      <SectionHeader title={t('mweb.createPod.placeCharges')} />
      {helperText ? (
        <Text fontSize={12} color="$muted">
          {helperText}
        </Text>
      ) : null}
      {value.map((row, idx) => (
        <YStack
          key={keys.current[idx]}
          gap={8}
          padding={12}
          borderRadius={16}
          borderWidth={1}
          borderColor="$borderColor"
        >
          <Input
            testID={`charge-label-${idx}`}
            {...inputStyle}
            value={row.label}
            onChangeText={(text) => update(idx, { label: text })}
            placeholder={chargeLabel}
            aria-label={chargeLabel}
          />
          <Input
            testID={`charge-amount-${idx}`}
            {...inputStyle}
            keyboardType="numeric"
            value={String(row.amount)}
            onChangeText={(text) => update(idx, { amount: Number(text) || 0 })}
            placeholder={chargeAmount}
            aria-label={chargeAmount}
          />
          <Input
            testID={`charge-note-${idx}`}
            {...inputStyle}
            value={row.note}
            onChangeText={(text) => update(idx, { note: text })}
            placeholder={chargeNote}
            aria-label={chargeNote}
          />
          <Text fontSize={12} color="$muted">
            {t('mweb.createPod.chargeWhoPays')}
          </Text>
          <YStack role="radiogroup" aria-label={t('mweb.createPod.chargeWhoPays')}>
            {PAYERS.map(({ mandatory, id, copy }) => {
              const checked = row.is_mandatory === mandatory;
              return (
                <XStack
                  key={id}
                  testID={`charge-payer-${idx}-${id}`}
                  tabIndex={0}
                  role="radio"
                  aria-checked={checked}
                  aria-label={t(copy)}
                  onPress={() => update(idx, { is_mandatory: mandatory })}
                  alignItems="center"
                  gap={8}
                  minHeight={44}
                  pressStyle={PRESS_STYLE.row}
                >
                  <MaterialIcons
                    name={checked ? 'radio-button-checked' : 'radio-button-unchecked'}
                    size={20}
                    color={checked ? primary : muted}
                  />
                  <Text flex={1} fontSize={13} color="$color">
                    {t(copy)}
                  </Text>
                </XStack>
              );
            })}
          </YStack>
          <XStack
            testID={`charge-remove-${idx}`}
            tabIndex={0}
            role="button"
            aria-label={t('mweb.createPod.removeCharge')}
            onPress={() => remove(idx)}
            alignItems="center"
            gap={4}
            pressStyle={PRESS_STYLE.row}
          >
            <MaterialIcons name="delete-outline" size={16} color={danger} />
            <Text fontSize={13} fontWeight="600" color="$danger">
              {t('mweb.createPod.remove')}
            </Text>
          </XStack>
        </YStack>
      ))}
      <XStack
        testID="charge-add"
        tabIndex={0}
        role="button"
        aria-label={t('mweb.createPod.addCharge')}
        onPress={add}
        alignItems="center"
        gap={4}
        pressStyle={PRESS_STYLE.row}
      >
        <MaterialIcons name="add" size={18} color={primary} />
        <Text fontSize={13} fontWeight="600" color="$accent">
          {t('mweb.createPod.addCharge')}
        </Text>
      </XStack>
    </YStack>
  );
}
