import type { ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import ImageRoundedIcon from '@mui/icons-material/ImageRounded';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useSelectedVenue } from '../../hooks/useSelectedVenue';
import { useTranslation } from '../../i18n/useTranslation';
import VenuePageFrame from '../venue-manage-page/VenuePageFrame';
import { MY_VENUES_SWITCHER } from '../venue-manage-page/queries';
import type { BannerKitEntity } from './banner-kit-form';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

interface Props {
  entity: BannerKitEntity;
  /** The option's catalogue keys (`mweb.studioOptions.*`): its title and the hint under it. */
  titleKey: string;
  hintKey: string;
  testId: string;
  /** The page body; a Venue page hands it the picked venue's id, a Host page an empty string. */
  children: (venueId: string) => ReactNode;
}

const HINT_SX = { color: 'text.secondary' } as const;

/**
 * A Host or Venue Options page around a banner panel: the title and the hint,
 * and for a venue the switcher with its loading, failed and no-venue states —
 * any status, so a venue under review can set its kit up first (the Partner
 * app's VenueSetupPage, and native's VenueSetupFrame / HostStudioFrame).
 */
export default function StudioOptionFrame({ entity, titleKey, hintKey, testId, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const venues = useQuery(MY_VENUES_SWITCHER, { skip: entity !== 'VENUE', fetchPolicy: 'cache-and-network' });
  const list = venues.data?.myVenues ?? [];
  const { venue, selectVenue } = useSelectedVenue(list);

  if (entity === 'HOST') {
    return (
      <Stack spacing={2.5} sx={{ maxWidth: 760, mx: 'auto', width: '100%' }} data-testid={testId}>
        <StudioPageHeader icon={<ImageRoundedIcon fontSize="small" />} title={t(titleKey)} />
        <Typography variant="body2" sx={HINT_SX}>
          {t(hintKey)}
        </Typography>
        {children('')}
      </Stack>
    );
  }
  return (
    <VenuePageFrame
      icon={<ImageRoundedIcon fontSize="small" />}
      title={t(titleKey)}
      venues={list}
      venue={venue}
      onSelect={selectVenue}
      loading={venues.loading && !venues.data}
      error={venues.error}
      noVenuesMessage={t('mweb.venueSettingsPage.noVenues')}
    >
      {venue && (
        <Stack spacing={2} data-testid={testId} sx={RISE_CHILDREN_SX}>
          <Typography variant="body2" sx={HINT_SX}>
            {t(hintKey)}
          </Typography>
          {children(venue.id)}
        </Stack>
      )}
    </VenuePageFrame>
  );
}
