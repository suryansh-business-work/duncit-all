import { useEffect, type ReactNode } from 'react';
import { gql, type TypedDocumentNode } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { Card, CardContent, Stack, Typography, type SxProps, type Theme } from '@mui/material';
import AppleIcon from '@mui/icons-material/Apple';
import ShopIcon from '@mui/icons-material/Shop';
import { DuncitButton } from '@duncit/buttons';
import type { StudioApp } from '@duncit/gql-types';
import { logs } from '@duncit/logs';
import { STUDIO_APPS_QUERY, studioAppPromo, type StudioAppStore, type StudioAppTarget } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';

type StudioAppsData = { studioApps: Pick<StudioApp, 'studio' | 'name' | 'mode' | 'play_store_url' | 'app_store_url'>[] };

/** The five studio apps and their store pages — public, read once and kept in the Apollo cache. */
const STUDIO_APPS: TypedDocumentNode<StudioAppsData> = gql(STUDIO_APPS_QUERY);

const STORE_ICON: Readonly<Record<StudioAppStore, ReactNode>> = {
  PLAY: <ShopIcon fontSize="small" />,
  APP_STORE: <AppleIcon fontSize="small" />,
};

/**
 * "Get the <app> app": the studio app for this page (@duncit/utils
 * studioAppPromo) — its store name, what it is for, and a Google Play and/or
 * App Store button that opens the store in a new tab. Draws nothing while
 * loading, on a failure (logged — an optional promo shows no error), or when
 * the app is on no store yet. It sits at the foot of the page, so a late
 * answer moves nothing above it. Native twin: components/StudioAppCard.
 */
export default function StudioAppCard({
  target,
  testId = 'studio-app-card',
  sx,
}: Readonly<{ target: StudioAppTarget; testId?: string; sx?: SxProps<Theme> }>) {
  const { t } = useTranslation();
  const { data, error } = useQuery(STUDIO_APPS, { fetchPolicy: 'cache-first' });
  useEffect(() => {
    if (error) logs.mWeb.error('studio-apps', 'promo', { error });
  }, [error]);
  const promo = studioAppPromo(data?.studioApps, target);
  if (!promo) return null;

  return (
    <Card data-testid={testId} sx={sx}>
      <CardContent>
        <Stack spacing={1}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            {t('studioMenu.getApp.title', { vars: { name: promo.name } })}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t(promo.aboutKey)}
          </Typography>
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', pt: 0.5 }}>
            {promo.links.map((link) => {
              const label = t(link.labelKey);
              return (
                <DuncitButton
                  key={link.store}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="outlined"
                  size="small"
                  startIcon={STORE_ICON[link.store]}
                  aria-label={t('mweb.socialHandles.opensInNewTab', { vars: { name: label } })}
                  data-testid={`${testId}-${link.store.toLowerCase()}`}
                >
                  {label}
                </DuncitButton>
              );
            })}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
