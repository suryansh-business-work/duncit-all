import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Stack } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { AUTO_ACCOUNT, hashtagSearchDefaults, hashtagSearchSchema, type HashtagSearchFormProps, type HashtagSearchValues, type SocialHashtagEdge } from './hashtag-search.types';

/** Each edge's Localization key, written out so the translation gate sees it used. */
const EDGE_LABEL: Record<SocialHashtagEdge, string> = {
  TOP: 'marketing.socialHashtags.edgeTop',
  RECENT: 'marketing.socialHashtags.edgeRecent',
};

/**
 * Social Accounts › Hashtags › Search: one hashtag, its top or last-24-hours
 * posts, and optionally which Instagram account to search through (each new
 * hashtag uses one of that account's 30 a week).
 */
export default function HashtagSearchForm({ busy, accounts, onSubmit }: Readonly<HashtagSearchFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => hashtagSearchSchema(t), [t]);
  const { control, handleSubmit } = useForm<HashtagSearchValues, unknown, HashtagSearchValues>({
    defaultValues: hashtagSearchDefaults,
    resolver: zodResolver(schema) as unknown as Resolver<HashtagSearchValues, unknown, HashtagSearchValues>,
  });
  const edgeOptions = (Object.keys(EDGE_LABEL) as SocialHashtagEdge[]).map((value) => ({ value, label: t(EDGE_LABEL[value]) }));
  const accountOptions = [
    { value: AUTO_ACCOUNT, label: t('marketing.socialHashtags.accountAuto') },
    ...accounts.filter((account) => account.platform === 'INSTAGRAM').map((account) => ({ value: account.id, label: account.handle ? `${account.name} (@${account.handle})` : account.name })),
  ];

  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} data-testid="hashtag-search-form">
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ alignItems: { md: 'flex-start' } }}>
        <Box sx={{ flex: 2, minWidth: 0 }}>
          <RhfTextField
            control={control}
            name="hashtag"
            label={t('marketing.socialHashtags.hashtag')}
            hint={t('marketing.socialHashtags.hashtagHint')}
            required
            disabled={busy}
            slotProps={{ htmlInput: { 'data-testid': 'hashtag-input' } }}
          />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <RhfSelect control={control} name="edge" label={t('marketing.socialHashtags.edge')} options={edgeOptions} disabled={busy} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <RhfSelect control={control} name="account_id" label={t('marketing.socialHashtags.account')} options={accountOptions} disabled={busy} />
        </Box>
        <DuncitButton type="submit" variant="contained" startIcon={<SearchIcon />} loading={busy} data-testid="hashtag-search">
          {t('marketing.socialHashtags.search')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
