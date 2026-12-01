import { FormHelperText, Paper, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { freeId, optionsOf, type Option } from '../../../canvas/graph';
import type { FieldProps } from './FieldInput';

/** The choices of a decision or the cases of a switch. Each is an exit on the card. */
export default function OptionsField({ field, label, value, error, onChange }: Readonly<FieldProps>) {
  const { t } = useTranslation();
  const options = optionsOf(value);
  const set = (index: number, patch: Partial<Option>) => onChange(options.map((option, at) => (at === index ? { ...option, ...patch } : option)));
  const add = () => onChange([...options, { key: freeId(options.map((option) => option.key), 'option'), label: '', when: '' }]);
  return (
    <Stack spacing={1}>
      <Typography variant="overline">{label}</Typography>
      {options.map((option, index) => (
        <Paper key={`option-${index + 1}`} variant="outlined" sx={{ p: 1 }}>
          <Stack spacing={1}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TextField size="small" sx={{ flex: 1 }} label={t('workflows.step.optionKey')} value={option.key} onChange={(event) => set(index, { key: event.target.value.replaceAll(/\W/g, '_') })} />
              <TextField size="small" sx={{ flex: 2 }} label={t('workflows.step.optionLabel')} value={option.label} onChange={(event) => set(index, { label: event.target.value })} />
              <DuncitIconButton size="small" aria-label={t('workflows.step.removeOption', { vars: { n: index + 1 } })} onClick={() => onChange(options.filter((_option, at) => at !== index))}>
                <DeleteOutlinedIcon fontSize="small" />
              </DuncitIconButton>
            </Stack>
            <TextField size="small" multiline label={t('workflows.step.optionWhen')} value={option.when} onChange={(event) => set(index, { when: event.target.value })} />
          </Stack>
        </Paper>
      ))}
      <FormHelperText error={Boolean(error)}>{error ?? field.help}</FormHelperText>
      <DuncitButton size="small" startIcon={<AddIcon />} onClick={add}>
        {t('workflows.step.addOption')}
      </DuncitButton>
    </Stack>
  );
}
