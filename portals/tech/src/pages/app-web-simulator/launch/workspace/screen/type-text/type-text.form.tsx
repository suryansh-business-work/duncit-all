import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { BLANK_TEXT, typeTextSchema, type TypeTextValues } from './type-text.types';

interface Props {
  disabled: boolean;
  onSubmit: (text: string) => void;
}

/** Text for the field the page has focused, for anybody who would rather not type on the picture. */
export default function TypeTextFormBody({ disabled, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => typeTextSchema({ required: t('simulator.type.required'), tooLong: t('simulator.type.tooLong') }), [t]);
  const { control, handleSubmit, reset } = useForm<TypeTextValues>({ resolver: zodResolver(schema), defaultValues: BLANK_TEXT });
  const submit = ({ text }: TypeTextValues) => {
    onSubmit(text);
    reset(BLANK_TEXT);
  };
  return (
    <Stack component="form" noValidate direction="row" spacing={1} sx={{ alignItems: 'flex-start' }} onSubmit={handleSubmit(submit)} aria-label={t('simulator.type.title')}>
      <RhfTextField control={control} name="text" size="small" label={t('simulator.type.text')} hint={t('simulator.type.hint')} disabled={disabled} autoComplete="off" />
      <DuncitButton type="submit" variant="outlined" disabled={disabled}>
        {t('simulator.type.send')}
      </DuncitButton>
    </Stack>
  );
}
