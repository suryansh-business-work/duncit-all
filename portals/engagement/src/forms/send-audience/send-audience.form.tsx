import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import CampaignIcon from '@mui/icons-material/Campaign';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { makeEngagementAudienceSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import type { EngagementAudienceValues, SendAudienceFormProps } from './send-audience.types';

/** Names the Marketing audience the ticked partners become, and says why they need engaging. */
export default function SendAudienceForm({ defaultName, onSubmit, onCancel }: Readonly<SendAudienceFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeEngagementAudienceSchema(t), [t]);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<EngagementAudienceValues>({ resolver: zodResolver(schema), defaultValues: { name: defaultName, description: '' } });

  return (
    <Stack spacing={2} component="form" noValidate onSubmit={handleSubmit(onSubmit)} data-testid="send-audience-form">
      <RhfTextField
        control={control}
        name="name"
        label={t('engagement.audience.name')}
        required
        slotProps={{ htmlInput: { 'data-testid': 'send-audience-name' } }}
      />
      <RhfTextField
        control={control}
        name="description"
        label={t('engagement.audience.description')}
        hint={t('engagement.audience.descriptionHint')}
        multiline
        minRows={2}
        slotProps={{ htmlInput: { 'data-testid': 'send-audience-description' } }}
      />
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton onClick={onCancel} disabled={isSubmitting} data-testid="send-audience-cancel">
          {t('engagement.audience.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" startIcon={<CampaignIcon />} disabled={isSubmitting} data-testid="send-audience-submit">
          {t('engagement.audience.send')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
