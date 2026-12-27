import { useMemo, useState } from 'react';
import { Alert, Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { parseApiError, venueFeatureSections, type StudioFlagState } from '@duncit/utils';
import FeatureSwitch from './FeatureSwitch';
import { useHiddenVenueOptions } from './useHiddenVenueOptions';

export interface VenueFeaturesProps {
  /** The signed-in partner's roles. */
  roles: readonly string[];
  autoPods: boolean;
  /** The server's flags as this surface reads them: `flags` on the Partners console, `appFlags` in the apps. */
  flags?: readonly StudioFlagState[];
  appFlags?: readonly StudioFlagState[];
  onError: (error: unknown) => void;
}

/**
 * Choose features: every page of the Venue Studio menu with a switch, under the
 * menu's own groups. One the venue cannot run without stays on. The Partners
 * console and mWeb mount this one component; the native app has its twin.
 */
export default function VenueFeatures({ roles, autoPods, flags, appFlags, onError }: Readonly<VenueFeaturesProps>) {
  const { t } = useTranslation();
  const { hidden, error, refetch, setShown, saving } = useHiddenVenueOptions();
  const [failed, setFailed] = useState<string | null>(null);
  const sections = useMemo(
    () => (hidden ? venueFeatureSections(roles, { autoPods, flags, appFlags }, hidden) : []),
    [roles, autoPods, flags, appFlags, hidden],
  );

  if (error) {
    return (
      <Alert
        severity="error"
        action={
          <DuncitButton size="small" color="inherit" onClick={() => refetch().catch(onError)}>
            {t('studioMenu.features.retry')}
          </DuncitButton>
        }
      >
        {t('studioMenu.features.loadFailed')}
      </Alert>
    );
  }
  if (!hidden) return <Skeleton variant="rounded" height={320} data-testid="venue-features-loading" />;

  const change = async (key: string, shown: boolean) => {
    setFailed(null);
    try {
      await setShown(key, shown);
    } catch (saveError) {
      onError(saveError);
      setFailed(parseApiError(saveError) || t('studioMenu.features.saveFailed'));
    }
  };

  return (
    <Stack spacing={2} data-testid="venue-features">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('studioMenu.features.intro')}
      </Typography>
      {failed && <Alert severity="error">{failed}</Alert>}
      {sections.map((section) => (
        <Card key={section.key} variant="outlined">
          <CardContent>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600, mb: 1 }}>
              {t(`studioMenu.group.${section.key}`)}
            </Typography>
            <Stack spacing={1.5}>
              {section.rows.map((row) => (
                <FeatureSwitch key={row.item.key} row={row} disabled={saving} onChange={(shown) => change(row.item.key, shown)} />
              ))}
            </Stack>
          </CardContent>
        </Card>
      ))}
    </Stack>
  );
}
