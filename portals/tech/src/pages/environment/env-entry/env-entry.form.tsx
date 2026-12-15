import { useEffect } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Link,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import ScienceIcon from '@mui/icons-material/Science';
import { DuncitButton } from '@duncit/buttons';
import { ModelSelect } from '@duncit/shell';
import type { EnvCategoryDef, EnvEntry, EnvFieldDef } from '../queries';
import {
  emptyValues,
  envEntrySchema,
  valuesFromEntry,
  type EnvEntryFormValues,
} from './env-entry.types';
import ConfigField from './ConfigField';
import EnvConfigFields from './EnvConfigFields';
import { isRequiredOnCreate } from './env-validation';
import { useEnvEntryMessages } from './useEnvEntryMessages';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  open: boolean;
  def: EnvCategoryDef;
  initial?: EnvEntry | null;
  busy?: boolean;
  testing?: boolean;
  onClose: () => void;
  onSubmit: (values: EnvEntryFormValues) => Promise<void> | void;
  onTest?: (entry: EnvEntry) => void;
}

/** The OpenAI entry's model is picked from the models switched on under Models. */
const isOpenAiModel = (def: EnvCategoryDef, field: EnvFieldDef) => def.category === 'OPENAI' && field.name === 'model';

export default function EnvEntryForm({ open, def, initial, busy, testing, onClose, onSubmit, onTest }: Readonly<Props>) {
  const { t } = useTranslation();
  const isEdit = !!initial;
  const messages = useEnvEntryMessages();
  const defaults = initial ? valuesFromEntry(initial) : emptyValues();
  const { control, handleSubmit, reset } = useForm<EnvEntryFormValues, any, EnvEntryFormValues>({
    defaultValues: defaults,
    resolver: zodResolver(envEntrySchema(def, isEdit, messages)) as unknown as Resolver<EnvEntryFormValues, any, EnvEntryFormValues>,
    mode: 'all',
  });

  useEffect(() => {
    reset(initial ? valuesFromEntry(initial) : emptyValues());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial, def]);

  const secretHelper = (name: string) => {
    if (!isEdit) return 'Required';
    return initial?.secrets.find((s) => s.key === `has_${name}`)?.present
      ? 'Leave blank to keep existing'
      : 'Required';
  };

  const fieldHelper = (field: EnvFieldDef) => {
    const saved = isEdit && initial?.secrets.some((s) => s.key === `has_${field.name}` && s.present);
    if (field.writeOnly && saved) return t('tech.environment.writeOnlySaved');
    if (field.hint) return field.hint;
    if (field.secret) return secretHelper(field.name);
    return ' ';
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{isEdit ? `Edit ${initial.name}` : `New ${def.label} entry`}</DialogTitle>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <DialogContent dividers>
          <Stack spacing={1.5}>
            {def.docUrl && (
              <Typography variant="body2" sx={{
                color: "text.secondary"
              }}>
                Where to find these?{' '}
                <Link href={def.docUrl} target="_blank" rel="noopener noreferrer" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}>
                  Open {def.label} dashboard
                  <OpenInNewIcon sx={{ fontSize: 14 }} />
                </Link>
              </Typography>
            )}
            {def.apiDocsUrl && (
              <Link href={def.apiDocsUrl} target="_blank" rel="noopener noreferrer" variant="body2" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}>
                {t('tech.environment.apiDocs')}
                <OpenInNewIcon sx={{ fontSize: 14 }} />
              </Link>
            )}
            <Controller
              control={control}
              name="name"
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  label={t('shell.common.name')}
                  error={!!fieldState.error}
                  helperText={fieldState.error?.message ?? 'A label to tell entries apart'}
                  fullWidth
                  required
                  autoComplete="off"
                  slotProps={{
                    htmlInput: { autoComplete: 'off', 'data-1p-ignore': true, 'data-lpignore': true }
                  }}
                />
              )}
            />
            <Controller
              control={control}
              name="description"
              render={({ field }) => (
                <TextField {...field} label={t('shell.common.description')} fullWidth multiline minRows={2} />
              )}
            />
            <Stack direction="row" spacing={2}>
              <Controller
                control={control}
                name="is_default"
                render={({ field }) => (
                  <FormControlLabel
                    control={<Switch checked={!!field.value} onChange={(e) => field.onChange(e.target.checked)} />}
                    label={t('tech.environment.default')}
                  />
                )}
              />
              <Controller
                control={control}
                name="is_active"
                render={({ field }) => (
                  <FormControlLabel
                    control={<Switch checked={!!field.value} onChange={(e) => field.onChange(e.target.checked)} />}
                    label={t('tech.environment.active')}
                  />
                )}
              />
            </Stack>

            <Typography
              variant="overline"
              sx={{
                color: "text.secondary",
                pt: 1
              }}>{def.label} config</Typography>
            <EnvConfigFields fields={def.fields} control={control} renderField={(field) => (
              <Controller
                key={field.name}
                control={control}
                name={`config.${field.name}`}
                defaultValue=""
                render={({ field: rhfField, fieldState }) => isOpenAiModel(def, field) ? (
                  <ModelSelect kind="CHAT" allowCustom value={rhfField.value} label={field.label} hint={fieldHelper(field)} error={fieldState.error?.message} onChange={rhfField.onChange} onBlur={rhfField.onBlur} />
                ) : (
                  <ConfigField
                    field={field}
                    value={rhfField.value}
                    error={fieldState.error?.message ?? false}
                    helperText={fieldHelper(field)}
                    required={!isEdit && isRequiredOnCreate(field, def.fields)}
                    categoryUsedIn={def.usedIn}
                    onChange={(e) => rhfField.onChange(e.target.value)}
                    onBlur={rhfField.onBlur}
                    onToggleBool={(_name, checked) => rhfField.onChange(checked ? 'true' : 'false')}
                  />
                )}
              />
            )} />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ justifyContent: 'space-between' }}>
          {isEdit && onTest ? (
            <DuncitButton startIcon={<ScienceIcon />} onClick={() => onTest(initial)} disabled={testing}>
              {testing ? 'Testing…' : 'Test connection'}
            </DuncitButton>
          ) : <span />}
          <Stack direction="row" spacing={1}>
            <DuncitButton onClick={onClose} disabled={busy}>{t('shell.common.cancel')}</DuncitButton>
            <DuncitButton type="submit" variant="contained" loading={busy}>{busy ? 'Saving…' : 'Save'}</DuncitButton>
          </Stack>
        </DialogActions>
      </form>
    </Dialog>
  );
}
