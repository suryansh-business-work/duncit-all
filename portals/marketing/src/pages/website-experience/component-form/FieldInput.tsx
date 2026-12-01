import { useFormContext, useWatch } from 'react-hook-form';
import { tokens } from '@duncit/theme';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import ColorField from '../../occasions-page/occasion-theme-form/ColorField';
import ColorListField from '../../occasions-page/occasion-theme-form/ColorListField';
import ShapePicker from '../../occasions-page/occasion-theme-form/ShapePicker';
import { RhfImage } from '../../occasions-page/rhf-fields';
import { fieldHint, fieldLabel, fieldOptions } from '../copy/field-copy';
import { asText } from '../registry';
import type { ExperienceFormValues, FieldDef } from '../types';
import MomentInZone from './MomentInZone';
import { asPath } from './names';
import SectionsField from './SectionsField';

interface Props {
  /** Where the component's values are kept in the form. */
  prefix: string;
  field: FieldDef;
  /** Where an uploaded picture or video is filed. */
  folder: string;
}

const LONG_ROWS = 3;

/** A line of text, and how much of it is left. */
function TextInput({ prefix, field }: Readonly<Omit<Props, 'folder'>>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  const name = asPath(`${prefix}.${field.key}`);
  const length = asText(useWatch({ control, name })).trim().length;
  const counter = field.max_length && field.type !== 'LINK' ? t('marketing.websiteExperience.counter', { vars: { n: String(length), max: String(field.max_length) } }) : '';
  return (
    <RhfTextField
      control={control}
      name={name}
      label={fieldLabel(t, field)}
      hint={[fieldHint(t, field), counter].filter(Boolean).join(' ')}
      required={field.required}
      type={field.type === 'NUMBER' ? 'number' : 'text'}
      multiline={field.type === 'LONG_TEXT'}
      minRows={field.type === 'LONG_TEXT' ? LONG_ROWS : undefined}
    />
  );
}

/** One value of a component, with the input its type calls for. */
export default function FieldInput({ prefix, field, folder }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  const name = asPath(`${prefix}.${field.key}`);
  const label = fieldLabel(t, field);
  const shared = { control, name, label, hint: fieldHint(t, field) };

  switch (field.type) {
    case 'IMAGE':
      return <RhfImage {...shared} folder={folder} required={field.required} />;
    case 'VIDEO':
      return <RhfImage {...shared} folder={folder} required={field.required} accept="video/*" />;
    case 'COLOR':
      return <ColorField {...shared} label={field.required ? t('marketing.websiteExperience.needed', { vars: { field: label } }) : label} />;
    case 'COLORS':
      return <ColorListField {...shared} seed={tokens.common.white} max={field.max ?? undefined} />;
    case 'BOOLEAN':
      return <RhfSwitch {...shared} />;
    case 'DATETIME':
      return <MomentInZone name={name} label={label} hint={shared.hint} required={field.required} />;
    case 'ENUM':
      return <RhfSelect {...shared} options={fieldOptions(t, field)} required={field.required} />;
    case 'ENUM_LIST':
      if (field.key === 'shapes') return <ShapePicker {...shared} />;
      return <RhfSelect {...shared} multiple options={fieldOptions(t, field)} required={field.required} />;
    case 'SECTIONS':
      return <SectionsField name={name} label={label} max={field.max ?? Infinity} folder={folder} />;
    default:
      return <TextInput prefix={prefix} field={field} />;
  }
}
