import { useController, useFormContext } from 'react-hook-form';
import { Autocomplete, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { asPath } from '../../component-form';
import type { PageOption } from '../../registry';
import type { ExperienceFormValues } from '../../types';

interface Props {
  /** A list of paths in the form. */
  name: string;
  label: string;
  hint: string;
  options: readonly PageOption[];
}

const pathsOf = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

/** Pages by their path: picked from the websites' own, or typed, `/blog/*` standing for everything under it. */
export default function PagesField({ name, label, hint, options }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  const { field, fieldState } = useController({ control, name: asPath(name) });
  const labelOf = (path: string): string => {
    const known = options.find((option) => option.path === path);
    return known ? t('marketing.websiteExperience.pageOption', { vars: { label: known.label, path } }) : path;
  };

  return (
    <Autocomplete<string, true, false, true>
      multiple
      freeSolo
      autoSelect
      size="small"
      options={options.map(({ path }) => path)}
      value={pathsOf(field.value)}
      onChange={(_event, next) => field.onChange([...new Set(next.map((path) => path.trim()).filter(Boolean))])}
      onBlur={field.onBlur}
      getOptionLabel={labelOf}
      renderInput={(params) => <TextField {...params} inputRef={field.ref} label={label} error={Boolean(fieldState.error)} helperText={fieldState.error?.message ?? hint} />}
    />
  );
}
