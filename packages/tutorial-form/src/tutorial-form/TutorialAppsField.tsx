import { MenuItem, TextField } from '@mui/material';
import { useTutorialTranslation } from '../i18n';
import type { TutorialOption } from './tutorial.types';

interface Props {
  value: string[];
  options: TutorialOption[];
  onChange: (apps: string[]) => void;
}

/** A multiple select hands back an array; browser autofill can hand back one comma-joined string. */
export const toAppList = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : String(value).split(',').filter(Boolean));

/** The duncit.com/apps pages a Learning is listed under, by app name. None keeps it off every app page. */
export default function TutorialAppsField({ value, options, onChange }: Readonly<Props>) {
  const { t } = useTutorialTranslation();
  const labelOf = (id: string) => options.find((option) => option.value === id)?.label ?? id;
  return (
    <TextField
      select
      fullWidth
      label={t('support.tutorials.fieldApps')}
      helperText={t('support.tutorials.fieldAppsHint')}
      value={value}
      onChange={(event) => onChange(toAppList(event.target.value))}
      slotProps={{
        select: { multiple: true, renderValue: (selected) => toAppList(selected).map(labelOf).join(', ') },
        htmlInput: { 'data-testid': 'tutorial-apps' },
      }}
    >
      {options.map((option) => (
        <MenuItem key={option.value} value={option.value}>
          {option.label}
        </MenuItem>
      ))}
    </TextField>
  );
}
