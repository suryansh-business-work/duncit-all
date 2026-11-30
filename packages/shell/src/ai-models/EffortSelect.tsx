import { MenuItem, TextField, type TextFieldProps } from '@mui/material';
import { useTranslation } from '../i18n/useTranslation';
import { effortLabel } from './format';

type Omitted = 'value' | 'onChange' | 'select' | 'children' | 'label' | 'slotProps';

export interface EffortSelectProps extends Omit<TextFieldProps, Omitted> {
  /** The efforts this model accepts. */
  efforts: readonly string[];
  /** '' is automatic. */
  value: string;
  onChange: (effort: string) => void;
  /** What automatic means for this model; left out when unknown. */
  automatic?: string;
  /** Names the model for a screen reader where several of these share a page. */
  ariaLabel?: string;
}

/** How hard a reasoning model thinks. Draws nothing for a model that takes no effort. */
export function EffortSelect({ efforts, value, onChange, automatic, ariaLabel, ...rest }: Readonly<EffortSelectProps>) {
  const { t } = useTranslation();
  if (efforts.length === 0) return null;
  const known = efforts.includes(value) ? value : '';
  return (
    <TextField
      {...rest}
      select
      size="small"
      label={ariaLabel ? undefined : t('shell.aiModels.effort.label')}
      value={known}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{ select: { displayEmpty: true, inputProps: ariaLabel ? { 'aria-label': ariaLabel } : undefined }, inputLabel: { shrink: true } }}
    >
      <MenuItem value="">{automatic ? t('shell.aiModels.effort.automaticIs', { vars: { effort: effortLabel(automatic, t) } }) : t('shell.aiModels.effort.automatic')}</MenuItem>
      {efforts.map((effort) => (
        <MenuItem key={effort} value={effort}>
          {effortLabel(effort, t)}
        </MenuItem>
      ))}
    </TextField>
  );
}
