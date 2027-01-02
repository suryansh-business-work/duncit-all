import { formResolver } from '../../utils/form-resolver';
import { useEffect, useMemo } from 'react';
import { Modal } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { ScrollView, Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { useBottomInset } from '@/hooks/useBottomNavSpace';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { blankAddress, makeAddressSchema } from '@duncit/forms/schemas';
import { fallbackT } from '@/i18n/fallback';
import { AddressFormField as Field } from './AddressFormField';

/** Bundled-English schema, for callers that parse outside React. The rules are
 * @duncit/forms' — mWeb's dialog renders the same ones (rules 27 and 40). */
export const addressSchema = makeAddressSchema(fallbackT);

export type AddressFormValues = z.infer<typeof addressSchema>;

/** The empty form. `label` is filled in by the sheet from the catalogue — it
 * is prefilled copy the user reads, so it cannot live here as a literal. */
export const blankAddressValues: AddressFormValues = blankAddress;

interface Props {
  open: boolean;
  title: string;
  initial?: AddressFormValues | null;
  saving?: boolean;
  onCancel: () => void;
  onSubmit: (values: AddressFormValues) => void;
}

/** Add/edit sheet for one saved address (React Hook Form + Zod). RN twin of
 * mWeb's AddressForm dialog. */
export function AddressFormSheet({
  open,
  title,
  initial,
  saving = false,
  onCancel,
  onSubmit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  // The sheet sits flush on the bottom edge, which the edge-to-edge window lets
  // the Android navigation bar paint over — without this the Save row is under it.
  const bottomInset = useBottomInset();
  // A new address opens with a suggested label the user can overwrite. Memoised
  // because the reset effect below depends on it: a fresh object every render
  // would re-fire that effect on every keystroke and wipe what was being typed.
  const schema = useMemo(() => makeAddressSchema(t), [t]);
  const blank = useMemo(
    () => ({ ...blankAddressValues, label: t('mweb.account.addressLabelDefault') }),
    [t],
  );
  const { control, handleSubmit, reset } = useForm<AddressFormValues, any, AddressFormValues>({
    defaultValues: initial ?? blank,
    resolver: formResolver<AddressFormValues>(schema),
    mode: 'onTouched',
  });

  useEffect(() => {
    if (open) reset(initial ?? blank);
  }, [open, initial, reset, blank]);

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onCancel}>
      <ModalThemeScope>
        <KeyboardScreen>
          <YStack
            flex={1}
            justifyContent="flex-end"
            testID="address-form-sheet"
            onAccessibilityEscape={onCancel}
          >
            <YStack
              pressStyle={PRESS_STYLE.surface}
              role="button"
              aria-label={t('mweb.common.close')}
              onPress={onCancel}
              position="absolute"
              top={0}
              left={0}
              right={0}
              bottom={0}
              backgroundColor="rgba(0,0,0,0.6)"
            />
            <YStack
              maxHeight="88%"
              backgroundColor="$background"
              borderTopLeftRadius={22}
              borderTopRightRadius={22}
              padding={16}
              paddingBottom={16 + bottomInset}
              gap={10}
            >
              <XStack alignItems="center" gap={8}>
                <Text
                  testID="address-form-title"
                  role="heading"
                  flex={1}
                  fontSize={17}
                  fontWeight="700"
                  color="$color"
                >
                  {title}
                </Text>
                <XStack
                  testID="address-close"
                  role="button"
                  aria-label={t('mweb.common.close')}
                  tabIndex={0}
                  onPress={onCancel}
                  width={44}
                  height={44}
                  alignItems="center"
                  justifyContent="center"
                  pressStyle={PRESS_STYLE.control}
                >
                  <MaterialIcons name="close" size={20} color={color} />
                </XStack>
              </XStack>
              <ScrollView>
                <YStack gap={10} paddingBottom={12}>
                  <Field name="label" label={t('mweb.account.labelHomeOffice')} control={control} />
                  <Field name="name" label={t('mweb.account.receiverName')} control={control} />
                  <Field name="phone" label={t('mweb.common.phone')} control={control} />
                  <Field name="line1" label={t('mweb.common.addressLine1')} control={control} />
                  <Field name="line2" label={t('mweb.account.addressLine2')} control={control} />
                  <Field name="landmark" label={t('mweb.account.landmark')} control={control} />
                  <XStack gap={12}>
                    <YStack flex={1}>
                      <Field name="city" label={t('mweb.common.city')} control={control} />
                    </YStack>
                    <YStack flex={1}>
                      <Field name="state" label={t('mweb.common.state')} control={control} />
                    </YStack>
                  </XStack>
                  <XStack gap={12}>
                    <YStack flex={1}>
                      <Field name="pincode" label={t('mweb.common.pincode')} control={control} />
                    </YStack>
                    <YStack flex={1}>
                      <Field name="country" label={t('mweb.common.country')} control={control} />
                    </YStack>
                  </XStack>
                </YStack>
              </ScrollView>
              <XStack gap={12}>
                <YStack flex={1}>
                  <DuncitButton
                    testID="address-cancel"
                    label={t('mweb.common.cancel')}
                    variant="soft"
                    tone="neutral"
                    size="lg"
                    fullWidth
                    onPress={onCancel}
                  />
                </YStack>
                <YStack flex={1}>
                  <DuncitButton
                    testID="address-save"
                    label={t('mweb.account.saveAddress')}
                    size="lg"
                    fullWidth
                    disabled={saving}
                    onPress={handleSubmit(onSubmit)}
                  />
                </YStack>
              </XStack>
            </YStack>
          </YStack>
        </KeyboardScreen>
      </ModalThemeScope>
    </Modal>
  );
}
