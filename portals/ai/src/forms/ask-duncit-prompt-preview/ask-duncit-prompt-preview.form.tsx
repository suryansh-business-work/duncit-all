import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MenuItem, Stack } from '@mui/material';
import Grid from '@mui/material/Grid';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { roleLabelKey } from '@duncit/utils';
import { CONTEXT_PAGES } from '../../pages/ask-duncit/shared/accessTypes';
import { ROLE_KEYS } from '../../pages/ask-duncit/shared/types';
import { askDuncitPromptPreviewDefaults, buildAskDuncitPromptPreviewSchema, type AskDuncitPromptPreviewFormProps, type AskDuncitPromptPreviewValues } from './ask-duncit-prompt-preview.types';

type PreviewResolver = Resolver<AskDuncitPromptPreviewValues, unknown, AskDuncitPromptPreviewValues>;

/** Whose prompt to show, and for what question (RHF + Zod). */
export default function AskDuncitPromptPreviewForm({ loading, onSubmit }: Readonly<AskDuncitPromptPreviewFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildAskDuncitPromptPreviewSchema(t), [t]);
  const { control, handleSubmit } = useForm<AskDuncitPromptPreviewValues, unknown, AskDuncitPromptPreviewValues>({
    defaultValues: askDuncitPromptPreviewDefaults,
    resolver: zodResolver(schema) as unknown as PreviewResolver,
    mode: 'onTouched',
  });
  return (
    <Stack component="form" noValidate onSubmit={handleSubmit(onSubmit)} data-testid="ask-duncit-prompt-preview-form" sx={{ gap: 2 }}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <RhfTextField control={control} name="role" select label={t('ai.askDuncit.role')} fullWidth>
            {ROLE_KEYS.map((role) => (
              <MenuItem key={role} value={role}>
                {t(roleLabelKey(role))}
              </MenuItem>
            ))}
          </RhfTextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <RhfTextField control={control} name="entity_type" select label={t('ai.askDuncit.context.previewPage')} fullWidth slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
            <MenuItem value="">{t('ai.askDuncit.context.anywhere')}</MenuItem>
            {CONTEXT_PAGES.map((page) => (
              <MenuItem key={page} value={page}>
                {page}
              </MenuItem>
            ))}
          </RhfTextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <RhfTextField control={control} name="question" label={t('ai.askDuncit.context.previewQuestion')} fullWidth />
        </Grid>
      </Grid>
      <DuncitButton type="submit" variant="contained" disabled={loading} sx={{ alignSelf: 'flex-start' }}>
        {t('ai.askDuncit.context.previewRun')}
      </DuncitButton>
    </Stack>
  );
}
