import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Breadcrumbs, Link, Stack, Typography } from '@mui/material';

import { StoreImage } from '../../components/StoreImage';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

export interface Crumb {
  label: string;
  to: string;
}

interface ShelfHeadingProps {
  title: string;
  description?: string;
  banner?: string;
  crumbs?: Crumb[];
  /** Extra content under the title, such as sub-category chips. */
  children?: ReactNode;
  /** Only the trail: the page draws its own title (a product page). */
  breadcrumbsOnly?: boolean;
  /** Show the trail even when it is only Home and this page. */
  homeCrumb?: boolean;
}

/** A shelf's title block: breadcrumbs, the name and blurb, and a banner where a collection has one. */
export function ShelfHeading({ title, description, banner, crumbs = [], children, breadcrumbsOnly = false, homeCrumb = !breadcrumbsOnly }: Readonly<ShelfHeadingProps>) {
  const { t } = useStoreT();
  return (
    <Stack>
      {crumbs.length > 0 || homeCrumb ? (
        <Breadcrumbs aria-label={t('ecommStore.shelf.breadcrumbs')} sx={{ pt: breadcrumbsOnly ? 0 : { md: '12px' }, fontSize: '0.8125rem', color: T.subtle, '& ol': { flexWrap: 'nowrap' }, '& li': { whiteSpace: 'nowrap' }, '& li:last-of-type': { minWidth: 0 } }}>
          <Link component={RouterLink} to={paths.home} underline="hover">
            {t('ecommStore.nav.home')}
          </Link>
          {crumbs.map((crumb) => (
            <Link key={crumb.to} component={RouterLink} to={crumb.to} underline="hover">
              {crumb.label}
            </Link>
          ))}
          <Typography aria-current="page" noWrap sx={{ font: 'inherit' }}>
            {title}
          </Typography>
        </Breadcrumbs>
      ) : null}
      {breadcrumbsOnly ? null : (
        <ShelfTitle title={title} description={description} banner={banner}>
          {children}
        </ShelfTitle>
      )}
    </Stack>
  );
}

/** The name and blurb; with a banner they share a sand band with it, and the whole picture shows at every width. */
function ShelfTitle({ title, description, banner, children }: Readonly<Omit<ShelfHeadingProps, 'crumbs' | 'breadcrumbsOnly' | 'homeCrumb'>>) {
  const words = (
    <Stack sx={{ gap: '14px', minWidth: 0 }}>
      <Typography variant="h1" sx={{ fontSize: { md: '3.25rem' } }}>{title}</Typography>
      {description ? <Typography sx={{ color: T.muted, maxWidth: '44em', fontSize: { md: '1.125rem' } }}>{description}</Typography> : null}
    </Stack>
  );
  return (
    <Stack sx={{ pt: '12px', gap: '12px' }}>
      {banner ? (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 3fr) minmax(0, 2fr)' },
            alignItems: 'center',
            gap: { xs: '8px', md: '32px' },
            bgcolor: T.brandTint,
            borderRadius: `${T.radius.card}px`,
            overflow: 'hidden',
            pl: { xs: '20px', md: '48px' },
            pr: { xs: '20px', md: '32px' },
            pt: { xs: '28px', sm: 0 },
          }}
        >
          <Box sx={{ py: { sm: '32px' } }}>{words}</Box>
          <StoreImage src={banner} alt="" width={480} height={300} eager sx={{ aspectRatio: 'auto', height: { xs: 220, md: 300 } }} />
        </Box>
      ) : (
        words
      )}
      {children}
    </Stack>
  );
}
