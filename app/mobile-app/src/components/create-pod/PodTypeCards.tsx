import { useEffect } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { createPodOffersFreeVenue } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { CreatePodForm } from './create-pod.types';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { FieldErrorText } from '@/components/Field';

/** The pod turned free: ₹0, and never a Smart Incentive. */
function makeFree(form: CreatePodForm) {
  form.setValue('pod_type', 'FREE', { shouldDirty: true });
  form.setValue('pod_amount_text', '0', { shouldDirty: true, shouldValidate: true });
  form.setValue('smart_incentive_enabled', false, { shouldDirty: true });
  form.setValue('smart_incentive_pct', '', { shouldDirty: true });
}

type IconName = keyof typeof MaterialIcons.glyphMap;

interface CardProps {
  testID: string;
  label: string;
  caption: string;
  icon: IconName;
  selected: boolean;
  onPress: () => void;
}

export function TypeCard({ testID, label, caption, icon, selected, onPress }: Readonly<CardProps>) {
  const { primary, color } = useThemeColors();
  return (
    <YStack
      testID={testID}
      tabIndex={0}
      role="radio"
      aria-label={label}
      aria-checked={selected}
      onPress={onPress}
      flex={1}
      padding={16}
      gap={4}
      borderRadius={16}
      borderWidth={2}
      borderColor={selected ? '$primary' : '$cardBorder'}
      backgroundColor={selected ? '$primarySoft' : '$surface'}
      alignItems="center"
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons name={icon} size={24} color={selected ? primary : color} />
      <Text fontSize={16} fontWeight="600" color="$color">
        {label}
      </Text>
      <Text fontSize={12} color="$muted" textAlign="center">
        {caption}
      </Text>
    </YStack>
  );
}

/** Free / Paid selector cards for Step 4 — the pod-type selector, both cards
 * offered to a physical and a virtual pod. A pod asking its venue for the
 * window free is free too: Paid goes, and Free is picked for the host (the
 * server refuses a free venue for a paid pod). mWeb twin. */
export function PodTypeCards({ form }: Readonly<{ form: CreatePodForm }>) {
  const { t } = useTranslation();
  const isFree = form.watch('pod_type') === 'FREE';
  const typeError = form.formState.errors.pod_type?.message;
  const freeVenue = createPodOffersFreeVenue({
    pod_mode: form.watch('pod_mode'),
    partner_request_id: form.watch('partner_request_id'),
    venue_slot_id: form.watch('venue_slot_id'),
    venue_offer_model: form.watch('venue_offer_model'),
  });

  useEffect(() => {
    if (freeVenue && !isFree) makeFree(form);
  }, [freeVenue, isFree, form]);

  const choose = (free: boolean) => {
    if (free === isFree) return;
    if (free) {
      makeFree(form);
    } else {
      form.setValue('pod_type', 'PAID', { shouldDirty: true, shouldValidate: true });
      // The ₹0 a Free pod forces was never typed by the host — a paid pod goes
      // back to a blank price field.
      form.setValue('pod_amount_text', '', { shouldDirty: true, shouldValidate: true });
    }
  };

  return (
    <YStack gap={6}>
      <XStack gap={12} role="radiogroup">
        <TypeCard
          testID="create-pod-free"
          label={t('mweb.createPod.podTypeFree')}
          caption={t('mweb.createPod.freeCaption')}
          icon="volunteer-activism"
          selected={isFree}
          onPress={() => choose(true)}
        />
        {freeVenue ? null : (
          <TypeCard
            testID="create-pod-paid"
            label={t('mweb.createPod.podTypePaid')}
            caption={t('mweb.createPod.paidCaption')}
            icon="payments"
            selected={!isFree}
            onPress={() => choose(false)}
          />
        )}
      </XStack>
      {freeVenue ? (
        <Text role="status" testID="create-pod-free-venue-ticket" fontSize={13} color="$muted">
          {t('mweb.createPod.freeVenueTicket')}
        </Text>
      ) : null}
      {typeError ? <FieldErrorText testID="pod_type-error">{typeError}</FieldErrorText> : null}
    </YStack>
  );
}
