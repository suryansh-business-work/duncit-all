import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Link, Stack, Typography } from '@mui/material';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';

import { useStoreT } from '../i18n';
import { STORE_TOKENS as T } from '../theme/tokens';

interface SectionHeadingProps {
  title: string;
  subtitle?: string;
  /** "View all" target; omitted hides the link. */
  viewAll?: string;
  /** The link's words; "View all" when not given. */
  viewAllLabel?: string;
  id?: string;
  /** Extra controls at the row's end, after "View all" (a rail's arrows). */
  actions?: ReactNode;
}

/** A section's title and muted line, with an optional "View all" link and controls on the right. */
export function SectionHeading({ title, subtitle, viewAll, viewAllLabel, id, actions }: Readonly<SectionHeadingProps>) {
  const { t } = useStoreT();
  return (
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', columnGap: '24px', rowGap: '12px', flexWrap: { xs: viewAll ? 'nowrap' : 'wrap', md: 'nowrap' }, mb: { xs: '16px', md: '28px' } }}>
      <Stack spacing="10px" sx={{ minWidth: 0 }}>
        <Typography id={id} variant="h2" component="h2">
          {title}
        </Typography>
        {subtitle ? <Typography color="text.secondary">{subtitle}</Typography> : null}
      </Stack>
      {viewAll || actions ? (
        <Stack direction="row" sx={{ alignItems: 'center', gap: '12px', flexShrink: 0 }}>
          {viewAll ? (
            <Link
              component={RouterLink}
              to={viewAll}
              underline="hover"
              aria-label={t('ecommStore.home.viewAllNamed', { vars: { name: title } })}
              sx={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: T.ctaInk, fontWeight: 700, fontSize: '0.875rem', whiteSpace: 'nowrap', minHeight: 44 }}
            >
              {viewAllLabel ?? t('ecommStore.home.viewAll')}
              <ArrowForwardRoundedIcon sx={{ fontSize: 16 }} aria-hidden />
            </Link>
          ) : null}
          {actions}
        </Stack>
      ) : null}
    </Stack>
  );
}
