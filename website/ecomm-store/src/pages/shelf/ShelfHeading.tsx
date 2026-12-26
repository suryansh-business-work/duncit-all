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

/** A shelf's title block: breadcrumbs, a banner when there is one, the name and blurb. */
export function ShelfHeading({ title, description, banner, crumbs = [], children, breadcrumbsOnly = false, homeCrumb = !breadcrumbsOnly }: Readonly<ShelfHeadingProps>) {
  const { t } = useStoreT();
  return (
    <Stack>
      {crumbs.length > 0 || homeCrumb ? (
        <Breadcrumbs aria-label={t('ecommStore.shelf.breadcrumbs')} sx={{ fontSize: '0.9375rem', color: T.subtle, '& ol': { flexWrap: 'nowrap' }, '& li': { whiteSpace: 'nowrap' }, '& li:last-of-type': { minWidth: 0 } }}>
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

function ShelfTitle({ title, description, banner, children }: Readonly<Omit<ShelfHeadingProps, 'crumbs' | 'breadcrumbsOnly' | 'homeCrumb'>>) {
  return (
    <Stack sx={{ pt: '20px', gap: '14px' }}>
      {banner ? (
        <Box sx={{ borderRadius: `${T.radius.card}px`, overflow: 'hidden', mb: '14px' }}>
          <StoreImage src={banner} alt="" width={1280} height={320} eager />
        </Box>
      ) : null}
      <Typography variant="h1">{title}</Typography>
      {description ? <Typography sx={{ color: T.muted, maxWidth: '44em', fontSize: { md: '1.125rem' } }}>{description}</Typography> : null}
      {children}
    </Stack>
  );
}
