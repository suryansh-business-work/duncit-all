import { useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { formatCurrency } from '@duncit/utils';
import { goalOptions } from '../../pages/boosts-page/labels';
import CityField from './CityField';
import { boostInitialValues, buildBoostSchema, postKey, type BoostFormValues, type BoostPostFormProps } from './boost-post.types';

const NUMBER = { htmlInput: { inputMode: 'numeric' as const } };
const LABEL_LENGTH = 60;

/** Which post, where, to whom and for how much. What it will cost is said above the button. */
export default function BoostPostForm({ posts, currency, dailyCap, submitting, onSubmit }: Readonly<BoostPostFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildBoostSchema(t, dailyCap), [t, dailyCap]);
  const { control, handleSubmit } = useForm<BoostFormValues>({
    defaultValues: boostInitialValues(dailyCap),
    resolver: zodResolver(schema) as unknown as Resolver<BoostFormValues>,
    mode: 'onTouched',
  });
  const [daily, days] = useWatch({ control, name: ['daily_budget', 'days'] });
  const options = useMemo(
    () => posts.map((post) => ({ value: postKey(post), label: `${(post.caption || post.permalink).slice(0, LABEL_LENGTH)} · ${post.account_name}` })),
    [posts]
  );
  const total = Number(daily) * Number(days);

  return (
    <Stack component="form" spacing={1} noValidate onSubmit={handleSubmit(onSubmit)} data-testid="boost-post-form">
      <RhfSelect control={control} name="post" label={t('marketing.boosts.post')} hint={t('marketing.boosts.postHint')} options={options} />
      <RhfSelect control={control} name="goal" label={t('marketing.boosts.goal')} options={goalOptions(t)} />
      <RhfTextField control={control} name="link_url" label={t('marketing.boosts.link')} hint={t('marketing.boosts.linkHint')} />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <RhfTextField
          control={control}
          name="daily_budget"
          label={t('marketing.boosts.dailyBudget', { vars: { currency } })}
          hint={t('marketing.boosts.dailyBudgetHint', { vars: { cap: formatCurrency(dailyCap, currency) } })}
          slotProps={NUMBER}
        />
        <RhfTextField control={control} name="days" label={t('marketing.boosts.days')} slotProps={NUMBER} />
      </Stack>
      <CityField control={control} />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <RhfTextField control={control} name="age_min" label={t('marketing.boosts.ageMin')} slotProps={NUMBER} />
        <RhfTextField control={control} name="age_max" label={t('marketing.boosts.ageMax')} slotProps={NUMBER} />
      </Stack>
      {total > 0 && (
        <Alert severity="info">
          {t('marketing.boosts.total', {
            vars: { total: formatCurrency(total, currency), daily: formatCurrency(Number(daily), currency), days },
          })}
        </Alert>
      )}
      <DuncitButton type="submit" variant="contained" loading={submitting} sx={{ alignSelf: 'flex-end' }}>
        {t('marketing.boosts.createPaused')}
      </DuncitButton>
    </Stack>
  );
}
