import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Stack } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import AudienceFields from './AudienceFields';
import {
  BLANK_OFFER_NOTIFICATION,
  OFFER_LIMITS,
  UNIT_MINUTES,
  makeOfferNotificationSchema,
  type DurationUnit,
  type OfferNotificationFormProps,
  type OfferNotificationValues,
} from './offer-notification.types';

const UNIT_KEYS: Record<DurationUnit, string> = {
  MINUTES: 'loyalty.offerNotifications.unitMinutes',
  HOURS: 'loyalty.offerNotifications.unitHours',
  DAYS: 'loyalty.offerNotifications.unitDays',
};

type TextName = Exclude<keyof OfferNotificationValues, 'unit' | 'audience' | 'location_id' | 'members'>;

const ROW_SX = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } } as const;

/** What the notification says, the code it gives, how long it runs and who gets it. */
export default function OfferNotificationForm({ onSubmit, busy }: Readonly<OfferNotificationFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeOfferNotificationSchema(t), [t]);
  const { control, handleSubmit } = useForm<OfferNotificationValues>({
    resolver: zodResolver(schema),
    defaultValues: BLANK_OFFER_NOTIFICATION,
    mode: 'onTouched',
  });
  const field = (name: TextName, label: string, hint: string) => ({ control, name, label: t(label), hint: t(hint) });
  return (
    <Stack component="form" noValidate onSubmit={handleSubmit(onSubmit)} spacing={1} data-testid="offer-notification-form">
      <RhfTextField {...field('title', 'loyalty.offerNotifications.titleLabel', 'loyalty.offerNotifications.titleHint')} required slotProps={{ htmlInput: { maxLength: OFFER_LIMITS.titleMax } }} />
      <RhfTextField {...field('message', 'loyalty.offerNotifications.messageLabel', 'loyalty.offerNotifications.messageHint')} required multiline minRows={2} slotProps={{ htmlInput: { maxLength: OFFER_LIMITS.messageMax } }} />
      <Box sx={ROW_SX}>
        <RhfTextField {...field('code', 'loyalty.offerNotifications.codeLabel', 'loyalty.offerNotifications.codeHint')} required />
        <RhfTextField {...field('discount_pct', 'loyalty.offerNotifications.discountLabel', 'loyalty.offerNotifications.discountHint')} required slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
        <RhfTextField {...field('duration', 'loyalty.offerNotifications.durationLabel', 'loyalty.offerNotifications.durationHint')} required slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
        <RhfSelect
          control={control}
          name="unit"
          label={t('loyalty.offerNotifications.unitLabel')}
          options={(Object.keys(UNIT_MINUTES) as DurationUnit[]).map((value) => ({ value, label: t(UNIT_KEYS[value]) }))}
        />
      </Box>
      <AudienceFields control={control} />
      <Box sx={ROW_SX}>
        <RhfTextField {...field('per_user_limit', 'loyalty.offerNotifications.perUserLabel', 'loyalty.offerNotifications.perUserHint')} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
        <RhfTextField {...field('max_uses', 'loyalty.offerNotifications.maxUsesLabel', 'loyalty.offerNotifications.maxUsesHint')} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
        <RhfTextField {...field('min_order_amount', 'loyalty.offerNotifications.minOrderLabel', 'loyalty.offerNotifications.minOrderHint')} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
      </Box>
      <DuncitButton type="submit" variant="contained" startIcon={<SendIcon />} disabled={busy} sx={{ alignSelf: 'flex-start' }}>
        {t('loyalty.offerNotifications.send')}
      </DuncitButton>
    </Stack>
  );
}
