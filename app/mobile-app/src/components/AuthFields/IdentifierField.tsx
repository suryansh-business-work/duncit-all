import type { ReactNode } from 'react';
import {
  useController,
  useWatch,
  type Control,
  type FieldValues,
  type Path,
} from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { readContactIdentifier } from '@duncit/forms/schemas';

import { COUNTRY_CODES } from '@/forms/components/country-codes';
import { SelectSheet, type SelectOption } from '@/forms/components/SelectSheet';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { countryFlagUrl } from '@/utils/location-tree';
import { AuthField } from './AuthField';

/** Options carry the dial as `value`, so the form stores the dial string. */
const DIAL_OPTIONS: SelectOption[] = COUNTRY_CODES.map((c) => ({
  value: c.dial,
  label: c.name,
  flag: countryFlagUrl(c.iso2),
  hint: c.dial,
}));

/** The "+91" chip inside the box; pressing it picks another country. */
function DialChip<T extends FieldValues>({
  control,
  name,
}: Readonly<{ control: Control<T>; name: Path<T> }>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const { field } = useController({ control, name });
  const dial = String(field.value ?? '');
  const label = t('mweb.common.code');

  return (
    <SelectSheet
      testID="dial-code"
      label={label}
      value={dial}
      placeholder={label}
      options={DIAL_OPTIONS}
      onPick={field.onChange}
      renderTrigger={(open) => (
        <XStack
          testID="dial-code"
          role="button"
          aria-label={`${label} ${dial}`}
          tabIndex={0}
          onPress={open}
          alignItems="center"
          gap={2}
          minHeight={44}
          paddingRight={8}
          borderRightWidth={1}
          borderColor="$borderColor"
          pressStyle={PRESS_STYLE.inline}
        >
          <Text fontSize={16} fontWeight="700" color="$color">
            {dial}
          </Text>
          <MaterialIcons name="arrow-drop-down" size={18} color={muted} />
        </XStack>
      )}
    />
  );
}

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  dialName: Path<T>;
  hint?: string;
  hintTone?: 'muted' | 'success';
  errorText?: string;
  trailing?: ReactNode;
  onSubmitEditing?: () => void;
  /** The mark while nothing is typed: a letter where a name row already has the person. */
  emptyIcon?: 'person-outline' | 'mail-outline';
}

/**
 * The one box that takes a mobile number or an email address. What is typed
 * decides the icon, and a number brings the dial code chip with it — read by
 * the same rule the schema validates with.
 */
export function IdentifierField<T extends FieldValues>({
  control,
  name,
  dialName,
  emptyIcon = 'person-outline',
  ...rest
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const [value, dial] = useWatch({ control, name: [name, dialName] });
  const { kind } = readContactIdentifier(String(value ?? ''), String(dial ?? ''));
  const phone = kind === 'PHONE';
  let icon: 'person-outline' | 'mail-outline' | 'smartphone' = emptyIcon;
  if (kind === 'EMAIL') icon = 'mail-outline';
  else if (phone) icon = 'smartphone';

  return (
    <AuthField
      control={control}
      name={name}
      label={t('mweb.quickAuth.identifierLabel')}
      icon={icon}
      prefix={phone ? <DialChip control={control} name={dialName} /> : null}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="username"
      textContentType="username"
      // One keyboard that types both: an address has letters and "@".
      keyboardType="email-address"
      {...rest}
    />
  );
}
