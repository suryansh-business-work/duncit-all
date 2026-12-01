import { useState } from 'react';
import { useFieldArray, useFormState, useWatch } from 'react-hook-form';
import { Chip, FormHelperText, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { SETTINGS_LIMITS, type SettingsControl } from './calendar-settings.types';

interface Props {
  control: SettingsControl;
  disabled: boolean;
  /** Ready-made parameters, offered until they are in the list. */
  library: readonly string[];
}

const keyOf = (text: string) => text.trim().toLowerCase();

/** The quality parameters as a list of texts: change one, take one out, write a new one, or add a ready-made one. */
function ParameterList({ control, disabled, library }: Readonly<Props>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'quality_parameters' });
  const { errors } = useFormState({ control, name: 'quality_parameters' });
  const rows = useWatch({ control, name: 'quality_parameters' });
  const [draft, setDraft] = useState('');
  const taken = new Set(rows.map((row) => keyOf(row.text)));
  const full = fields.length >= SETTINGS_LIMITS.parameters;
  const left = library.filter((item) => !taken.has(keyOf(item)));
  const repeated = draft.trim() !== '' && taken.has(keyOf(draft));
  const problem = errors.quality_parameters?.root?.message;

  const addDraft = () => {
    append({ text: draft.trim() });
    setDraft('');
  };

  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2" component="h3">
        {t('marketing.planner.parameters')}
      </Typography>
      {fields.map((row, index) => (
        <Stack key={row.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }} data-testid="settings-parameter">
          <RhfTextField
            control={control}
            name={`quality_parameters.${index}.text`}
            size="small"
            label={t('marketing.planner.parameterNumber', { vars: { number: index + 1 } })}
            disabled={disabled}
            slotProps={{ htmlInput: { maxLength: SETTINGS_LIMITS.parameterLength } }}
          />
          <DuncitIconButton aria-label={t('marketing.planner.removeItem', { vars: { item: rows[index]?.text ?? '' } })} disabled={disabled} onClick={() => remove(index)}>
            <DeleteOutlineIcon />
          </DuncitIconButton>
        </Stack>
      ))}
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <TextField
          fullWidth
          size="small"
          label={t('marketing.planner.parameterAdd')}
          value={draft}
          disabled={disabled || full}
          onChange={(event) => setDraft(event.target.value)}
          error={repeated}
          helperText={repeated ? t('marketing.planner.alreadyThere') : t('marketing.planner.parameterAddHint')}
          slotProps={{ htmlInput: { maxLength: SETTINGS_LIMITS.parameterLength } }}
        />
        <DuncitButton variant="outlined" startIcon={<AddIcon />} disabled={disabled || full || repeated || draft.trim() === ''} onClick={addDraft} data-testid="settings-parameter-add">
          {t('marketing.planner.add')}
        </DuncitButton>
      </Stack>
      {problem && <FormHelperText error>{problem}</FormHelperText>}
      {left.length > 0 && (
        <Stack spacing={0.75} data-testid="settings-parameter-library">
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('marketing.planner.parameterSuggestions')}
          </Typography>
          <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {left.map((item) => (
              <Chip key={item} size="small" variant="outlined" icon={<AddIcon />} label={item} clickable disabled={disabled || full} onClick={() => append({ text: item })} />
            ))}
          </Stack>
        </Stack>
      )}
    </Stack>
  );
}

/** What a good post is for the team, the score it should reach, and whether posts are checked by themselves. */
export default function QualitySection({ control, disabled, library }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.planner.sectionQuality')} subtitle={t('marketing.planner.sectionQualityBody')}>
      <Stack spacing={2}>
        <ParameterList control={control} disabled={disabled} library={library} />
        <RhfTextField control={control} name="quality_min_score" type="number" label={t('marketing.planner.minScore')} hint={t('marketing.planner.minScoreHint')} disabled={disabled} />
        <RhfSwitch control={control} name="quality_auto_check" label={t('marketing.planner.autoCheck')} hint={t('marketing.planner.autoCheckHint')} disabled={disabled} />
      </Stack>
    </SectionCard>
  );
}
