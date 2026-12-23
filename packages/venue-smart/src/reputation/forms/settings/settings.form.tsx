import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useReputationCopy } from '../../copy';
import type { ReputationSettings } from '../../reputation.documents';
import { REPLY_STYLES } from '../../reputation.rules';
import FormActions from '../FormActions';
import { BRAND_VOICE_MAX, makeReputationSettingsSchema, PLACE_ID_MAX, settingsDefaults, type ReputationSettingsValues } from './settings.types';

interface Props {
  settings: ReputationSettings;
  onSubmit: (values: ReputationSettingsValues) => Promise<void>;
}

/** The venue's Reviews & ratings settings. */
export default function ReputationSettingsForm({ settings, onSubmit }: Readonly<Props>) {
  const { t } = useReputationCopy();
  const schema = useMemo(() => makeReputationSettingsSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<ReputationSettingsValues>({ resolver: zodResolver(schema), defaultValues: settingsDefaults(settings) });
  const styles = REPLY_STYLES.map((value) => ({ value, label: t(`venueReputation.reviews.styles.${value}`) }));
  return (
    <Stack spacing={1.5} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="reputation-settings-form">
      <RhfTextField control={control} name="google_place_id" label={t('venueReputation.settings.placeId')} hint={t('venueReputation.settings.placeIdHint')} slotProps={{ htmlInput: { maxLength: PLACE_ID_MAX } }} />
      <RhfSwitch control={control} name="ai_enabled" label={t('venueReputation.settings.aiEnabled')} hint={t('venueReputation.settings.aiEnabledHint')} />
      <RhfTextField control={control} name="brand_voice" label={t('venueReputation.settings.brandVoice')} hint={t('venueReputation.settings.brandVoiceHint')} multiline minRows={2} slotProps={{ htmlInput: { maxLength: BRAND_VOICE_MAX } }} />
      <RhfSelect control={control} name="reply_style" label={t('venueReputation.settings.replyStyle')} options={styles} />
      <RhfSwitch control={control} name="complaints_enabled" label={t('venueReputation.settings.complaints')} />
      <FormActions submitLabel={t('venueReputation.common.save')} busy={formState.isSubmitting} testId="reputation-settings" />
    </Stack>
  );
}
