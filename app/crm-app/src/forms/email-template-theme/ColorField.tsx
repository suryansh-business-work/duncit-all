import { useState } from 'react';
import { View } from 'react-native';
import { useController, useWatch, type Control } from 'react-hook-form';
import { XStack, YStack } from 'tamagui';
import { isHexColor } from '@duncit/regex';

import { TextField } from '@/components/TextField';
import { RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { distinctColors } from './colorGrid';
import { ColorPickerSheet } from './ColorPickerSheet';
import type { EmailThemeColorField, EmailThemeValues } from './email-template-theme.types';

interface Props {
  control: Control<EmailThemeValues>;
  name: EmailThemeColorField;
  label: string;
  /** Copy key of the hint under the code, when the field has one. */
  hintKey?: string;
}

/**
 * A colour as its hex code beside a swatch that opens the colour picker — the
 * portal's swatch and code pair; either can be edited. The swatch paints the
 * email's colour (data, not the app's theme) once the code is valid.
 */
export function ColorField({ control, name, label, hintKey }: Readonly<Props>) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const { field } = useController({ control, name });
  const values = useWatch({ control });
  const value = String(field.value).trim();
  return (
    <XStack gap="$2" alignItems="flex-start">
      <YStack
        role="button"
        aria-label={t('crmApp.emailTemplates.pickColor', { vars: { name: label } })}
        onPress={() => setPicking(true)}
        width={44}
        height={44}
        marginTop="$6"
        borderRadius={RADII.sm}
        borderWidth={1}
        borderColor="$inputBorder"
        backgroundColor="$soft"
        overflow="hidden"
        testID={`theme-pick-${name}`}
      >
        {isHexColor(value) ? (
          <View style={{ flex: 1, backgroundColor: value }} testID={`theme-swatch-${name}`} />
        ) : null}
      </YStack>
      <YStack flex={1}>
        <TextField
          control={control}
          name={name}
          label={label}
          hint={hintKey ? t(hintKey) : undefined}
          testID={`theme-${name}`}
        />
      </YStack>
      <ColorPickerSheet
        open={picking}
        title={label}
        value={value}
        themeColors={distinctColors(Object.values(values))}
        onPick={field.onChange}
        onClose={() => setPicking(false)}
        testID={`theme-picker-${name}`}
      />
    </XStack>
  );
}
