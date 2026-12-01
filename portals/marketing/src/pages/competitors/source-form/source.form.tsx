import { useEffect, useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { DialogActions, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { KIND_LABEL, optionsOf } from '../copy';
import PickFields from './PickFields';
import { AUTO_KIND, BLANK_SOURCE, LINK_KINDS, sourceSchema, waysFor, type SourceFormProps, type SourceFormValues, type SourceWay } from './source.types';

export { BLANK_SOURCE, LINK_KINDS, sourceSchema, toSourceInput, waysFor } from './source.types';

const WAY_LABEL: Record<SourceWay, string> = {
  LINK: 'marketing.competitors.form.wayLink',
  WHATSAPP: 'marketing.competitors.form.wayWhatsapp',
  ACCOUNT: 'marketing.competitors.form.wayAccount',
};

const kindOptions = (t: Translate) => [{ value: AUTO_KIND, label: t('marketing.competitors.form.kindAuto') }, ...optionsOf(LINK_KINDS, KIND_LABEL, t)];

/** One more place to read: a link or handle, a WhatsApp group, or (for our own side) a connected account. */
export default function SourceForm({ owner, busy, onSubmit, onCancel }: Readonly<SourceFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => sourceSchema(t), [t]);
  const { control, handleSubmit, setValue } = useForm<SourceFormValues>({ defaultValues: BLANK_SOURCE, resolver: zodResolver(schema) as Resolver<SourceFormValues>, mode: 'onTouched' });
  const way = useWatch({ control, name: 'way' });

  // A picker that is drawn again is empty, so what it held before goes with it.
  useEffect(() => {
    setValue('group', '');
    setValue('account', '');
  }, [way, setValue]);

  const submit = handleSubmit(async (values) => {
    await onSubmit(values);
  });

  return (
    <form noValidate onSubmit={submit} aria-label={t('marketing.competitors.form.sourceLabel')} data-testid="source-form">
      <Stack spacing={1.5} sx={{ pt: 1 }}>
        <RhfSelect control={control} name="way" label={t('marketing.competitors.form.way')} options={waysFor(owner).map((value) => ({ value, label: t(WAY_LABEL[value]) }))} disabled={busy} />
        {way === 'LINK' ? (
          <>
            <RhfTextField control={control} name="link" label={t('marketing.competitors.form.link')} hint={t('marketing.competitors.form.linkHint')} disabled={busy} />
            <RhfSelect control={control} name="kind" label={t('marketing.competitors.network')} options={kindOptions(t)} hint={t('marketing.competitors.form.kindHint')} disabled={busy} />
          </>
        ) : (
          <PickFields control={control} way={way} busy={busy} />
        )}
        <RhfTextField control={control} name="label" label={t('marketing.competitors.form.label')} hint={t('marketing.competitors.form.labelHint')} disabled={busy} />
      </Stack>
      <DialogActions sx={{ px: 0, pb: 0 }}>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy} data-testid="source-submit">
          {t('marketing.competitors.addSource')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
