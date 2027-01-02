import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { parseApiError } from '@duncit/utils';

import { ProductGridItems, ProductGridList } from '../../components/ProductGrid';
import { STORE_SEARCH, type StoreSearchInput, type StoreSearchPage } from '../../graphql/catalog';
import { useStoreT } from '../../i18n';
import { PAGE_SIZE } from './useShelfFilters';

/** One further page of the same search, added under the first. */
function MorePage({ input, page }: Readonly<{ input: StoreSearchInput; page: number }>) {
  const { t } = useStoreT();
  const { data, error } = useQuery(STORE_SEARCH, { variables: { input: { ...input, page } } });
  if (error) {
    return (
      <Box component="li" sx={{ gridColumn: '1 / -1' }}>
        <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert>
      </Box>
    );
  }
  return <ProductGridItems products={data?.storeSearch.items ?? []} />;
}

interface ShelfResultsProps {
  /** The search, for its first page. */
  input: StoreSearchInput;
  first: StoreSearchPage;
  /** How many pages show, one under the other. */
  pages: number;
  onMore: () => void;
}

/** The shelf's grid, "Showing 24 of 60" and the button that adds the next page to it. */
export function ShelfResults({ input, first, pages, onMore }: Readonly<ShelfResultsProps>) {
  const { t } = useStoreT();
  const shown = Math.min(first.total, pages * PAGE_SIZE);
  const left = first.total - shown;
  const further = Array.from({ length: pages - 1 }, (_, index) => index + 2);
  return (
    <>
      <ProductGridList beside>
        <ProductGridItems products={first.items} />
        {further.map((page) => (
          <MorePage key={page} input={input} page={page} />
        ))}
      </ProductGridList>
      {first.total > PAGE_SIZE ? (
        <Stack sx={{ alignItems: 'center', gap: '16px', pt: { xs: '44px', md: '64px' } }}>
          <Typography color="text.secondary" aria-live="polite">
            {t('ecommStore.shelf.showing', { vars: { shown, total: first.total } })}
          </Typography>
          {left > 0 ? (
            <DuncitButton variant="outlined" size="large" onClick={onMore}>
              {t('ecommStore.shelf.showMore', { vars: { count: Math.min(left, PAGE_SIZE) } })}
            </DuncitButton>
          ) : null}
        </Stack>
      ) : null}
    </>
  );
}
