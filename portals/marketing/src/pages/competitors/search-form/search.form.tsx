import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import TravelExploreIcon from '@mui/icons-material/TravelExplore';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { BLANK_SEARCH, searchSchema, type SearchFormProps, type SearchFormValues } from './search.types';

export { BLANK_SEARCH, searchSchema } from './search.types';

/** What to look for on the internet; empty is a general search. */
export default function SearchForm({ busy, onSubmit }: Readonly<SearchFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => searchSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<SearchFormValues>({ defaultValues: BLANK_SEARCH, resolver: zodResolver(schema) as Resolver<SearchFormValues>, mode: 'onChange' });

  const submit = handleSubmit(async ({ brief }) => {
    if (await onSubmit(brief)) reset(BLANK_SEARCH);
  });

  return (
    <form noValidate onSubmit={submit} aria-label={t('marketing.competitors.found.formLabel')} data-testid="competitor-search-form">
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'flex-start' } }}>
        <RhfTextField control={control} name="brief" label={t('marketing.competitors.found.brief')} hint={t('marketing.competitors.found.briefHint')} disabled={busy} />
        <DuncitButton type="submit" variant="contained" startIcon={<TravelExploreIcon />} loading={busy} sx={{ flexShrink: 0, mt: { md: 1 } }}>
          {t('marketing.competitors.found.searchNow')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
