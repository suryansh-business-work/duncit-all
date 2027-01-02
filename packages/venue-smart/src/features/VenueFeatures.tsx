import { useMemo, useState } from 'react';
import { Alert, Card, CardContent, Divider, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { parseApiError, venueFeatureSections, type StudioFlagState } from '@duncit/utils';
import FeatureSwitch from './FeatureSwitch';
import { useHiddenVenueOptions } from './useHiddenVenueOptions';

const GROUP_LABEL_SX = {
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
  color: 'text.secondary',
  px: 0.5,
} as const;

export interface VenueFeaturesProps {
  /** The signed-in partner's roles. */
  roles: readonly string[];
  autoPods: boolean;
  /** The server's flags as this surface reads them: `flags` on the Partners console, `appFlags` in the apps. */
  flags?: readonly StudioFlagState[];
  appFlags?: readonly StudioFlagState[];
  onError: (error: unknown) => void;
  /** `member` draws the mWeb groups: a small capital label over a card of rows
   * with hairlines, as native does. The console's cards are the default. */
  appearance?: 'console' | 'member';
}

/**
 * Choose features: every page of the Venue Studio menu with a switch, under the
 * menu's own groups. One the venue cannot run without stays on. The Partners
 * console and mWeb mount this one component; the native app has its twin.
 */
export default function VenueFeatures({
  roles,
  autoPods,
  flags,
  appFlags,
  onError,
  appearance = 'console',
}: Readonly<VenueFeaturesProps>) {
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
      {sections.map((section) => {
        const title = t(`studioMenu.group.${section.key}`);
        const rows = section.rows.map((row) => (
          <FeatureSwitch key={row.item.key} row={row} disabled={saving} onChange={(shown) => change(row.item.key, shown)} />
        ));
        return appearance === 'member' ? (
          <Stack key={section.key} spacing={1}>
            <Typography component="h2" sx={GROUP_LABEL_SX}>
              {title}
            </Typography>
            <Card>
              <CardContent>
                <Stack spacing={1.5} divider={<Divider flexItem />}>
                  {rows}
                </Stack>
              </CardContent>
            </Card>
          </Stack>
        ) : (
          <Card key={section.key} variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600, mb: 1 }}>
                {title}
              </Typography>
              <Stack spacing={1.5}>{rows}</Stack>
            </CardContent>
          </Card>
        );
      })}
    </Stack>
  );
}
