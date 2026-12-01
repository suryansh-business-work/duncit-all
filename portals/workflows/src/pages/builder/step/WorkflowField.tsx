import { MenuItem, TextField } from '@mui/material';
import { asText } from '../../../canvas/text';
import { useWorkflowChoices } from '../../../lib/useWorkflowChoices';
import type { FieldProps } from './FieldInput';

/** Another workflow, never this one. */
export default function WorkflowField({ field, label, value, error, onChange, ownId }: Readonly<FieldProps & { ownId?: string }>) {
  const { choices } = useWorkflowChoices();
  const rows = choices.filter((row) => row.id !== ownId);
  const id = asText(value);
  return (
    <TextField select size="small" fullWidth required={field.required} label={label} value={rows.some((row) => row.id === id) ? id : ''} error={Boolean(error)} helperText={error ?? field.help} onChange={(event) => onChange(event.target.value)}>
      {rows.map((row) => (
        <MenuItem key={row.id} value={row.id}>
          {row.name}
        </MenuItem>
      ))}
    </TextField>
  );
}
