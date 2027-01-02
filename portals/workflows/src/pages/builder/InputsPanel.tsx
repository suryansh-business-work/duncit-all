import { useId } from 'react';
import { Box, FormControlLabel, FormHelperText, MenuItem, Paper, Stack, Switch, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { freeId } from '../../canvas/graph';
import { linesOf } from '../../lib/format';
import { INPUT_TYPE_KEYS } from '../../lib/labels';
import type { InputField, InputType } from '../../lib/types';

interface RowProps {
  input: InputField;
  onChange: (patch: Partial<InputField>) => void;
  onRemove: () => void;
}

/** One input: its key, what it is called and what it takes. */
function InputRow({ input, onChange, onRemove }: Readonly<RowProps>) {
  const { t } = useTranslation();
  const requiredHintId = useId();
  return (
    <Paper variant="outlined" sx={{ p: 1 }}>
      <Stack spacing={1}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <TextField size="small" sx={{ flex: 1 }} label={t('workflows.inputs.key')} value={input.key} onChange={(event) => onChange({ key: event.target.value.replaceAll(/\W/g, '_') })} slotProps={{ htmlInput: { maxLength: 40 } }} />
          <TextField size="small" sx={{ flex: 1 }} label={t('workflows.inputs.label')} value={input.label} onChange={(event) => onChange({ label: event.target.value })} slotProps={{ htmlInput: { maxLength: 80 } }} />
          <DuncitIconButton size="small" aria-label={t('workflows.inputs.remove', { vars: { name: input.label || input.key } })} onClick={onRemove}>
            <DeleteOutlinedIcon fontSize="small" />
          </DuncitIconButton>
        </Stack>
        <TextField select size="small" label={t('workflows.inputs.type')} value={input.type} onChange={(event) => onChange({ type: event.target.value as InputType })}>
          {Object.entries(INPUT_TYPE_KEYS).map(([type, key]) => (
            <MenuItem key={type} value={type}>
              {t(key)}
            </MenuItem>
          ))}
        </TextField>
        {input.type === 'SELECT' ? (
          <TextField size="small" multiline minRows={2} label={t('workflows.inputs.options')} defaultValue={input.options.join('\n')} onChange={(event) => onChange({ options: linesOf(event.target.value) })} />
        ) : null}
        <TextField size="small" label={t('workflows.inputs.defaultValue')} value={input.default_value} onChange={(event) => onChange({ default_value: event.target.value })} />
        <Box>
          <FormControlLabel control={<Switch size="small" checked={input.required} onChange={(event) => onChange({ required: event.target.checked })} slotProps={{ input: { 'aria-describedby': requiredHintId } }} />} label={t('workflows.inputs.required')} />
          <FormHelperText id={requiredHintId}>{t('workflows.inputs.requiredHint')}</FormHelperText>
        </Box>
      </Stack>
    </Paper>
  );
}

/** What a run is started with. Saved with the drawing. */
export default function InputsPanel({ inputs, onChange }: Readonly<{ inputs: InputField[]; onChange: (inputs: InputField[]) => void }>) {
  const { t } = useTranslation();
  const add = () => onChange([...inputs, { key: freeId(inputs.map((input) => input.key), 'value'), label: '', type: 'TEXT', required: false, default_value: '', help: '', options: [] }]);
  return (
    <Stack spacing={1.5} data-testid="workflow-inputs">
      <Typography variant="subtitle2" component="h2">
        {t('workflows.inputs.title')}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {inputs.length ? t('workflows.inputs.hint', { vars: { reference: `{{inputs.${inputs[0].key}}}` } }) : t('workflows.inputs.empty')}
      </Typography>
      {inputs.map((input, index) => (
        <InputRow
          // The key is being typed, so the place in the list names the row.
          key={`input-${index + 1}`}
          input={input}
          onChange={(patch) => onChange(inputs.map((one, at) => (at === index ? { ...one, ...patch } : one)))}
          onRemove={() => onChange(inputs.filter((_one, at) => at !== index))}
        />
      ))}
      <DuncitButton size="small" variant="outlined" startIcon={<AddIcon />} onClick={add}>
        {t('workflows.inputs.add')}
      </DuncitButton>
    </Stack>
  );
}
