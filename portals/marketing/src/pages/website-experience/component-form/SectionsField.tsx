import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { FormHelperText, Paper, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { RhfImage } from '../../occasions-page/rhf-fields';
import { asText } from '../registry';
import type { ExperienceFormValues, Section } from '../types';
import { asPath } from './names';

interface Props {
  name: string;
  label: string;
  max: number;
  folder: string;
}

const EMPTY: Section = { heading: '', body: '', image_url: '' };

/** What the form holds there, as sections. */
const sectionsOf = (value: unknown): Section[] => (Array.isArray(value) ? value.filter((one): one is Section => typeof one === 'object' && one !== null) : []);

/** The blocks of a landing page, under its top: a heading, a paragraph and a picture each. */
export default function SectionsField({ name, label, max, folder }: Readonly<Props>) {
  const { t } = useTranslation();
  const labelId = useId();
  const { control, setValue, getFieldState, formState } = useFormContext<ExperienceFormValues>();
  const sections = sectionsOf(useWatch({ control, name: asPath(name) }));
  const message = asText(getFieldState(asPath(name), formState).error?.message);
  const commit = (next: Section[]) => setValue(asPath(name), next, { shouldDirty: true, shouldValidate: true });

  return (
    <Stack spacing={1.5} role="group" aria-labelledby={labelId}>
      <Typography id={labelId} variant="subtitle2">
        {label}
      </Typography>
      {sections.map((_section, index) => {
        const at = `${name}.${index}`;
        const number = String(index + 1);
        return (
          <Paper key={at} variant="outlined" sx={{ p: 1.5 }}>
            <Stack spacing={1}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="body2">{t('marketing.websiteExperience.section.title', { vars: { n: number } })}</Typography>
                <DuncitButton size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={() => commit(sections.filter((_one, position) => position !== index))}>
                  {t('marketing.websiteExperience.section.remove', { vars: { n: number } })}
                </DuncitButton>
              </Stack>
              <RhfTextField control={control} name={asPath(`${at}.heading`)} label={t('marketing.websiteExperience.section.heading')} size="small" />
              <RhfTextField control={control} name={asPath(`${at}.body`)} label={t('marketing.websiteExperience.section.body')} multiline minRows={2} size="small" />
              <RhfImage control={control} name={asPath(`${at}.image_url`)} label={t('marketing.websiteExperience.section.image')} folder={folder} />
            </Stack>
          </Paper>
        );
      })}
      <DuncitButton size="small" startIcon={<AddIcon />} disabled={sections.length >= max} onClick={() => commit([...sections, EMPTY])} sx={{ alignSelf: 'flex-start' }}>
        {t('marketing.websiteExperience.section.add')}
      </DuncitButton>
      {message && <FormHelperText error>{message}</FormHelperText>}
    </Stack>
  );
}
