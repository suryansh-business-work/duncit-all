import { useState } from 'react';
import { useFormState, type Control } from 'react-hook-form';
import type { AdRequestFormValues } from '@duncit/forms/schemas';

import { Accordion } from '@/components/details/Accordion';
import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';

type FieldName = 'redirect_url' | 'target_audience';

/** Where the ad opens and who it should reach, each behind its own row. */
export function AdOptionalFields({ control }: Readonly<{ control: Control<AdRequestFormValues> }>) {
  const { t } = useTranslation();
  const { errors } = useFormState({ control, name: ['redirect_url', 'target_audience'] });
  const [open, setOpen] = useState<Record<FieldName, boolean>>({
    redirect_url: false,
    target_audience: false,
  });
  // A row with an error stays open: what blocks the submit must be in sight.
  const row = (name: FieldName, testID: string) => ({
    testID,
    plain: true,
    error: Boolean(errors[name]),
    open: open[name] || Boolean(errors[name]),
    onToggle: () => setOpen((current) => ({ ...current, [name]: !current[name] })),
  });
  return (
    <>
      <Accordion
        {...row('redirect_url', 'ad-fold-redirect')}
        icon="link"
        title={t('adRequest.form.redirectUrl')}
        hint={t('adRequest.form.redirectUrlHint')}
      >
        <FormTextField
          control={control}
          name="redirect_url"
          label={t('adRequest.form.redirectUrl')}
          keyboardType="url"
          autoCapitalize="none"
        />
      </Accordion>
      <Accordion
        {...row('target_audience', 'ad-fold-audience')}
        icon="groups"
        title={t('adRequest.form.targetAudience')}
        hint={t('adRequest.form.targetAudienceHint')}
      >
        <FormTextField
          control={control}
          name="target_audience"
          label={t('adRequest.form.targetAudience')}
          multiline
        />
      </Accordion>
    </>
  );
}
