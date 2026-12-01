import { Fragment, type ReactNode } from 'react';
import { useFieldArray, type Control, type FieldValues, type Path } from 'react-hook-form';
import { Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { paramContext } from '../wa-aisensy/helpers';

interface Props<T extends FieldValues> {
  control: Control<T>;
  /** The template body, so a row can show the sentence its value lands in. */
  body: string;
  /** What these params mean here — a campaign resolves variables per recipient,
   * a test send does not, so the caption is the caller's to write. */
  hint: ReactNode;
  /** What stands at the end of a value's box: a way to put a variable in it. */
  adornment?: (index: number) => ReactNode;
  /** Sets a value's box among what else a form asks about it; on its own otherwise. */
  wrap?: (index: number, box: ReactNode) => ReactNode;
}

/**
 * The template's variables, in the order WhatsApp fills them.
 *
 * The rows are laid out from the template (see `useTemplateFields`) and there is
 * deliberately no add or remove: the count is the template's, and letting it be
 * edited by hand is how a send reached AiSensy with the wrong number of values.
 * Generic over the form so the campaign and the test send share one row list.
 */
export default function ParamsField<T extends FieldValues>({
  control,
  body,
  hint,
  adornment,
  wrap = (_index, box) => box,
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const { fields } = useFieldArray({ control, name: 'template_params' as never });
  if (fields.length === 0) return null;

  return (
    <Stack spacing={1}>
      <Typography variant="overline" sx={{
        color: "text.secondary"
      }}>
        {t('marketingWhatsapp.paramsTitle')}
      </Typography>
      <Typography variant="caption" sx={{
        color: "text.secondary"
      }}>
        {hint}
      </Typography>
      {fields.map((field, index) => (
        <Fragment key={field.id}>
          {wrap(
            index,
            <RhfTextField
              control={control}
              name={`template_params.${index}.value` as Path<T>}
              label={t('marketingWhatsapp.paramLabel', { vars: { n: `{{${index + 1}}}` } })}
              size="small"
              hint={paramContext(body, index + 1) || undefined}
              slotProps={adornment && { input: { endAdornment: adornment(index) } }}
            />
          )}
        </Fragment>
      ))}
    </Stack>
  );
}
