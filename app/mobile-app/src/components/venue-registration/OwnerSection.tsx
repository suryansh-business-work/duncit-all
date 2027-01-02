import type { Control } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import type { RegisterVenueValues } from '@duncit/forms/schemas';

import { FormTextField } from '@/components/FormTextField';
import { DobDateField } from '@/forms/account-edit/DobDateField';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  control: Control<RegisterVenueValues>;
  accountEmail: string;
}

/** Who hosts reach, and where slot requests arrive. Web twin: OwnerSection. */
export function OwnerSection({ control, accountEmail }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack gap={spacing.fieldField}>
      <YStack
        gap={spacing.xs}
        padding={spacing.card}
        borderRadius={radii.md}
        backgroundColor="$soft"
      >
        <Text fontSize={14} fontWeight="600" color="$color">
          {t('partners.registerVenuePage.whereSlotRequestsArrive')}
        </Text>
        <Text fontSize={13} color="$muted">
          {t('partners.registerVenuePage.hints.slotRequests')}
        </Text>
      </YStack>
      <FormTextField
        control={control}
        name="owner_name"
        label={t('partners.registerVenuePage.ownerName')}
        hint={t('partners.registerVenuePage.hints.ownerName')}
        autoComplete="name"
        required
      />
      <FormTextField
        control={control}
        name="owner_email"
        label={t('partners.registerVenuePage.ownerEmail')}
        hint={accountEmail ? t('partners.registerVenuePage.hints.ownerEmail') : undefined}
        // An account that joined with a number holds no address: it is typed here.
        editable={!accountEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        required
      />
      <FormTextField
        control={control}
        name="owner_phone"
        label={t('partners.registerVenuePage.ownerPhone')}
        hint={t('partners.registerVenuePage.hints.ownerPhone')}
        keyboardType="phone-pad"
        autoComplete="tel"
        required
      />
      <DobDateField
        control={control}
        name="owner_dob"
        minAge={0}
        label={t('partners.registerVenuePage.ownerDob')}
        hint={t('partners.registerVenuePage.hints.ownerDob')}
        required
      />
      <FormTextField
        control={control}
        name="owner_address"
        label={t('partners.registerVenuePage.ownerAddress')}
        hint={t('partners.registerVenuePage.hints.ownerAddress')}
        autoComplete="street-address"
        multiline
        numberOfLines={3}
        required
      />
    </YStack>
  );
}
