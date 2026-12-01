import { useFormContext, useWatch } from 'react-hook-form';
import { Box, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import ContrastChip from '../../occasions-page/occasion-theme-form/ContrastChip';
import { FIELD_GROUP_LABEL } from '../copy/field-copy';
import { asText, shownFields } from '../registry';
import type { ComponentDef, ExperienceFormValues, FieldDef, FieldValues } from '../types';
import FieldInput from './FieldInput';

interface Props {
  index: number;
  def: ComponentDef;
  folder: string;
}

type Group = FieldDef['group'];

/** The fields by their group, groups in the order the registry first names them. */
function grouped(fields: readonly FieldDef[]): [Group, FieldDef[]][] {
  const groups = new Map<Group, FieldDef[]>();
  for (const field of fields) groups.set(field.group, [...(groups.get(field.group) ?? []), field]);
  return [...groups];
}

/** Whether the words can be read on the colours that were picked. */
function Readable({ values }: Readonly<{ values: FieldValues }>) {
  const { t } = useTranslation();
  return <ContrastChip pair={t('marketing.websiteExperience.wordsOnSurface')} fill={asText(values.background_color)} ink={asText(values.text_color)} />;
}

/** Everything a component asks for, as its other values stand: a field that depends on another comes and goes with it. */
export default function RegistryFields({ index, def, folder }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  const values = useWatch({ control, name: `components.${index}.values` });
  const prefix = `components.${index}.values`;

  return (
    <Stack spacing={2.5}>
      {grouped(shownFields(def, values)).map(([group, fields]) => (
        <Box key={group} component="section" aria-label={t(FIELD_GROUP_LABEL[group])}>
          <Typography variant="overline" component="h4" sx={{ color: 'text.secondary', display: 'block', mb: 1 }}>
            {t(FIELD_GROUP_LABEL[group])}
          </Typography>
          <Stack spacing={1.5}>
            {fields.map((field) => (
              <FieldInput key={field.key} prefix={prefix} field={field} folder={folder} />
            ))}
            {group === 'APPEARANCE' && values.theme === 'CUSTOM' && <Readable values={values} />}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}
