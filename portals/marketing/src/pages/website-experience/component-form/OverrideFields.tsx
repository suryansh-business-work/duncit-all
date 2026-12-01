import { useState } from 'react';
import { MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { fieldLabel } from '../copy/field-copy';
import { overridableFields } from '../registry';
import type { ComponentDef, FieldValues } from '../types';
import FieldInput from './FieldInput';

interface Props {
  /** Where the values that differ are kept in the form. */
  prefix: string;
  def: ComponentDef;
  /** The component's own values. */
  base: FieldValues;
  /** The ones that differ; a key that is not there keeps the component's own. */
  values: FieldValues;
  folder: string;
  /** What is said while nothing differs. */
  emptyText: string;
  onChange: (values: FieldValues) => void;
}

/** The values that differ on one website or in one variant: pick a field, then write what it holds there. */
export default function OverrideFields({ prefix, def, base, values, folder, emptyText, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState('');
  const offered = overridableFields(def, { ...base, ...values });
  const different = def.fields.filter((field) => field.key in values);
  const rest = offered.filter((field) => !(field.key in values));

  const add = (key: string) => {
    onChange({ ...values, [key]: base[key] ?? '' });
    setPicked('');
  };
  const remove = (key: string) => onChange(Object.fromEntries(Object.entries(values).filter(([held]) => held !== key)));

  return (
    <Stack spacing={1.5}>
      {different.length === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {emptyText}
        </Typography>
      )}
      {different.map((field) => {
        const label = t('marketing.websiteExperience.override.remove', { vars: { field: fieldLabel(t, field) } });
        return (
          <Stack key={field.key} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
            <Stack sx={{ flex: 1, minWidth: 0 }}>
              <FieldInput prefix={prefix} field={field} folder={folder} />
            </Stack>
            <Tooltip title={label}>
              <DuncitIconButton aria-label={label} onClick={() => remove(field.key)}>
                <CloseIcon fontSize="small" />
              </DuncitIconButton>
            </Tooltip>
          </Stack>
        );
      })}
      {rest.length > 0 && (
        <TextField select size="small" label={t('marketing.websiteExperience.override.add')} value={picked} onChange={(event) => add(event.target.value)} sx={{ maxWidth: 360 }}>
          {rest.map((field) => (
            <MenuItem key={field.key} value={field.key}>
              {fieldLabel(t, field)}
            </MenuItem>
          ))}
        </TextField>
      )}
    </Stack>
  );
}
