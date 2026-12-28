import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Chip, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import ListEditorPage from '../../components/ListEditorPage';
import ShowWindow from '../../components/ShowWindow';
import ViewOnStoreButton from '../../components/ViewOnStoreButton';
import { storeLinks } from '../../lib/store-links';
import { STORE_OCCASIONS } from '../../queries/occasions';
import OccasionForm from './occasion-form';
import { STORE_THEME_KEYS } from './occasion-themes';
import { useOccasionEditor, type OccasionRow } from './useOccasionEditor';

/** The festive looks of the pet store and when each is worn. The top one wins where two overlap. */
export default function OccasionsPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(STORE_OCCASIONS, { fetchPolicy: 'cache-and-network' });
  const rows = useMemo<OccasionRow[]>(
    () => [...(data?.storeOccasions ?? [])].sort((a, b) => b.sort_order - a.sort_order).map((occasion) => ({ ...occasion, id: occasion.slug })),
    [data],
  );
  const editor = useOccasionEditor(rows);
  return (
    <ListEditorPage<OccasionRow>
      title={t('ecommPortal.nav.occasions')}
      subtitle={t('ecommPortal.occasions.subtitle')}
      addLabel={t('ecommPortal.occasions.add')}
      emptyText={t('ecommPortal.occasions.empty')}
      items={rows}
      loading={loading}
      error={error}
      editor={editor}
      extraActions={<ViewOnStoreButton href={storeLinks.home()} label={t('ecommPortal.homePage.viewStore')} />}
      getName={(occasion) => occasion.label}
      renderSecondary={(occasion) => (
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.5 }}>
          <Chip size="small" variant="outlined" label={t(STORE_THEME_KEYS[occasion.theme])} />
          {occasion.is_active ? null : <Chip size="small" variant="outlined" label={t('shell.common.inactive')} />}
          <ShowWindow from={occasion.starts_at} to={occasion.ends_at} />
        </Stack>
      )}
      renderForm={(props) => <OccasionForm {...props} />}
      testId="occasions-page"
    />
  );
}
