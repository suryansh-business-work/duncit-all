import { useWatch, type Control } from 'react-hook-form';
import { Spinner, Text, XStack, YStack } from 'tamagui';

import { FormTextField } from '@/components/FormTextField';
import { useLoadingRegion } from '@/components/Skeleton';
import { useTranslation } from '@/hooks/useTranslation';
import type { CheckoutContact, CheckoutFormValues } from './checkout.types';

export interface CheckoutContactFieldsProps {
  control: Control<CheckoutFormValues>;
  /** Contact resolved from the loaded profile — rendered directly so the card
   * doesn't depend solely on the form-prefill timing (falls back to form state). */
  contact?: CheckoutContact | null;
  /** True while the profile is still loading — shows a spinner instead of blanks. */
  loading?: boolean;
  /** The account holds no address (it joined with a number): one is typed here. */
  askEmail: boolean;
  /** The order is shipped, so the courier's number is typed here. */
  askDeliveryPhone: boolean;
}

/** One "label · value" row in the read-only contact summary. */
function SummaryRow({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <XStack justifyContent="space-between" alignItems="center" gap={12}>
      <Text fontSize={13} color="$muted">
        {label}
      </Text>
      <Text
        flex={1}
        fontSize={13.5}
        fontWeight="700"
        color="$color"
        textAlign="right"
        numberOfLines={1}
      >
        {value}
      </Text>
    </XStack>
  );
}

/** "Contact details" section — a summary, read-only but for an address the
 * account lacks and a shipped order's courier number. The name/email/phone come
 * from the loaded profile (rendered directly, falling back to the form prefill
 * which is still what gets sent on pay) and can only be changed from the
 * profile. While the profile is still loading a spinner shows instead of blanks. */
export function CheckoutContactFields({
  control,
  contact,
  loading,
  askEmail,
  askDeliveryPhone,
}: Readonly<CheckoutContactFieldsProps>) {
  const { t } = useTranslation();
  const loadingRegion = useLoadingRegion(t('mweb.checkout.contactLoading'));
  const [fullName, email, phoneExtension, phoneNumber] = useWatch({
    control,
    name: ['full_name', 'email', 'phone_extension', 'phone_number'],
  });
  const displayName = contact?.name || fullName;
  const displayEmail = contact?.email || email;
  const ext = contact?.phone_extension || phoneExtension;
  const num = contact?.phone_number || phoneNumber;
  const phone = [ext, num].filter(Boolean).join(' ');

  return (
    <YStack gap={10}>
      <Text
        role="heading"
        fontSize={12}
        fontWeight="700"
        color="$muted"
        letterSpacing={0.6}
        textTransform="uppercase"
      >
        {t('mweb.checkout.contactDetails')}
      </Text>
      <YStack
        testID="checkout-contact-summary"
        gap={8}
        padding={12}
        borderRadius={12}
        backgroundColor="$surface"
        borderWidth={1}
        borderColor="$borderColor"
      >
        {loading ? (
          <XStack testID="checkout-contact-loading" alignItems="center" gap={8} {...loadingRegion}>
            <Spinner color="$primary" />
            <Text fontSize={13} color="$muted">
              {t('mweb.checkout.contactLoading')}
            </Text>
          </XStack>
        ) : (
          <>
            <SummaryRow label={t('mweb.checkout.contactName')} value={displayName} />
            {askEmail ? null : (
              <SummaryRow label={t('mweb.checkout.contactEmail')} value={displayEmail} />
            )}
            {askDeliveryPhone || !num ? null : (
              <SummaryRow label={t('mweb.checkout.contactPhone')} value={phone} />
            )}
          </>
        )}
      </YStack>
      {askEmail ? (
        <FormTextField
          control={control}
          name="email"
          label={t('mweb.checkout.contactEmail')}
          required
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
        />
      ) : null}
      {askDeliveryPhone ? (
        <FormTextField
          control={control}
          name="delivery_phone"
          label={t('mweb.checkout.deliveryPhone')}
          required
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
        />
      ) : null}
      <Text fontSize={12} color="$muted">
        {t('mweb.checkout.contactEditNote')}
      </Text>
    </YStack>
  );
}
