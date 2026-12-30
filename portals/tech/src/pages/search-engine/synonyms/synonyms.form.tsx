import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { MAX_GROUPS, MAX_WORDS, MAX_WORD_CHARS, joinGroups, splitGroups, synonymsSchema, type SynonymsValues } from './synonyms.types';

interface Props {
  groups: string[][];
  busy: boolean;
  onSubmit: (groups: string[][]) => void;
}

/** Words a search treats as the same: one group per line. */
export default function SynonymsForm({ groups, busy, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const stored = joinGroups(groups);
  const { control, handleSubmit, reset } = useForm<SynonymsValues>({
    defaultValues: { text: stored },
    resolver: zodResolver(
      synonymsSchema({
        tooFew: t('tech.searchEngine.synonymsTooFew'),
        tooMany: t('tech.searchEngine.synonymsTooMany', { vars: { max: String(MAX_WORDS) } }),
        tooLong: t('tech.searchEngine.synonymsTooLong', { vars: { max: String(MAX_WORD_CHARS) } }),
        tooManyGroups: t('tech.searchEngine.synonymsTooManyGroups', { vars: { max: String(MAX_GROUPS) } }),
      }),
    ),
    mode: 'onTouched',
  });

  // What was saved comes back cleaned up, so the form shows what is stored.
  useEffect(() => reset({ text: stored }), [reset, stored]);

  return (
    <SectionCard title={t('tech.searchEngine.synonymsTitle')} subtitle={t('tech.searchEngine.synonymsSubtitle')}>
      <form onSubmit={handleSubmit((values) => onSubmit(splitGroups(values.text)))} noValidate data-testid="synonyms-form">
        <Stack spacing={2}>
          <RhfTextField control={control} name="text" label={t('tech.searchEngine.synonymsLabel')} hint={t('tech.searchEngine.synonymsHint')} multiline minRows={4} />
          <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
            <DuncitButton type="submit" variant="contained" loading={busy}>{t('tech.searchEngine.save')}</DuncitButton>
          </Stack>
        </Stack>
      </form>
    </SectionCard>
  );
}
