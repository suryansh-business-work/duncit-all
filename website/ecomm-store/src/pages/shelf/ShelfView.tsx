import type { ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box } from '@mui/material';
import SearchOffRoundedIcon from '@mui/icons-material/SearchOffRounded';
import { DuncitButton } from '@duncit/buttons';
import { parseApiError } from '@duncit/utils';

import { PageSkeleton } from '../../components/PageSkeleton';
import { EmptyState } from '../../components/EmptyState';
import { STORE_SEARCH } from '../../graphql/catalog';
import { useStoreT } from '../../i18n';
import { FilterBar } from './filter-bar';
import { ShelfResults } from './ShelfResults';
import { toSearchInput, useShelfFilters, type ShelfScope } from './useShelfFilters';

interface ShelfViewProps {
  scope: ShelfScope;
  /** The page's own heading block (title, banner, breadcrumbs). */
  header: ReactNode;
}

/** Every product listing: its heading, the row of filter chips and the grid, all kept in the URL. */
export function ShelfView({ scope, header }: Readonly<ShelfViewProps>) {
  const { t } = useStoreT();
  const controls = useShelfFilters();
  const input = { ...toSearchInput(controls.filters, scope), page: 1 };
  const { data, previousData, loading, error } = useQuery(STORE_SEARCH, { variables: { input } });
  const page = (data ?? previousData)?.storeSearch;

  return (
    <Box>
      {header}
      <FilterBar page={page} controls={controls} scope={scope} />
      {error ? <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert> : null}
      {loading && !page ? <PageSkeleton of="cards" /> : null}
      {page?.items.length === 0 ? (
        <EmptyState
          icon={<SearchOffRoundedIcon />}
          title={t('ecommStore.shelf.emptyTitle')}
          body={t('ecommStore.shelf.emptyBody')}
          action={<DuncitButton onClick={controls.clearAll}>{t('ecommStore.filters.clearAll')}</DuncitButton>}
        />
      ) : null}
      {page && page.items.length > 0 ? (
        <ShelfResults input={input} first={page} pages={controls.filters.page} onMore={() => controls.setPage(controls.filters.page + 1)} />
      ) : null}
    </Box>
  );
}
