import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Card, CardContent, Divider, Stack } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { PinnedAction } from '@duncit/ui/pinned-action';
import ChoiceChips from '../../../common/ChoiceChips';
import { useIsPhone } from '../../../common/phone';
import { useReputationCopy } from '../../copy';
import type { ReputationSettings } from '../../reputation.documents';
import { REPLY_STYLES } from '../../reputation.rules';
import FormActions from '../FormActions';
import { BRAND_VOICE_MAX, makeReputationSettingsSchema, PLACE_ID_MAX, settingsDefaults, type ReputationSettingsValues } from './settings.types';

interface Props {
  settings: ReputationSettings;
  onSubmit: (values: ReputationSettingsValues) => Promise<void>;
}

/** The venue's Reviews & ratings settings; at phone width the two switches share a card, as in the app, and Save is pinned where the host pins. */
export default function ReputationSettingsForm({ settings, onSubmit }: Readonly<Props>) {
  const { t } = useReputationCopy();
  const schema = useMemo(() => makeReputationSettingsSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<ReputationSettingsValues>({ resolver: zodResolver(schema), defaultValues: settingsDefaults(settings) });
  const styles = REPLY_STYLES.map((value) => ({ value, label: t(`venueReputation.reviews.styles.${value}`) }));
  const phone = useIsPhone();
  const toneLabel = t('venueReputation.settings.replyStyle');
  const ai = <RhfSwitch control={control} name="ai_enabled" label={t('venueReputation.settings.aiEnabled')} hint={t('venueReputation.settings.aiEnabledHint')} />;
  const complaints = <RhfSwitch control={control} name="complaints_enabled" label={t('venueReputation.settings.complaints')} />;
  return (
    <Stack spacing={1.5} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="reputation-settings-form">
      <RhfTextField control={control} name="google_place_id" label={t('venueReputation.settings.placeId')} hint={t('venueReputation.settings.placeIdHint')} slotProps={{ htmlInput: { maxLength: PLACE_ID_MAX } }} />
      {phone ? (
        <Card variant="outlined" data-testid="reputation-settings-switches">
          <CardContent>
            <Stack spacing={1.5} divider={<Divider flexItem />}>
              {ai}
              {complaints}
            </Stack>
          </CardContent>
        </Card>
      ) : (
        ai
      )}
      <RhfTextField control={control} name="brand_voice" label={t('venueReputation.settings.brandVoice')} hint={t('venueReputation.settings.brandVoiceHint')} multiline minRows={2} slotProps={{ htmlInput: { maxLength: BRAND_VOICE_MAX } }} />
      {phone ? (
        <Controller
          control={control}
          name="reply_style"
          render={({ field }) => <ChoiceChips label={toneLabel} options={styles} value={field.value} onChange={field.onChange} testId="reputation-settings-tone" />}
        />
      ) : (
        <RhfSelect control={control} name="reply_style" label={toneLabel} options={styles} />
      )}
      {phone ? null : complaints}
      <PinnedAction testId="reputation-settings-bar">
        <FormActions submitLabel={t('venueReputation.common.save')} busy={formState.isSubmitting} testId="reputation-settings" />
      </PinnedAction>
    </Stack>
  );
}
