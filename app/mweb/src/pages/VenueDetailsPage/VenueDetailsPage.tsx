import { useMemo, useState } from 'react';
import { useEntityPageMeta } from '../../app/pageMeta';
import { useQuery } from '@apollo/client/react';
import ContentCopyIcon from '@mui/icons-material/ContentCopyRounded';
import StorefrontIcon from '@mui/icons-material/StorefrontOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineRounded';
import {
  CircularProgress,
  Snackbar,
  Stack,
} from '@mui/material';
import { DuncitIconButton } from '@duncit/buttons';
import { venueImages } from '@duncit/utils';
import { useNavigate, useParams } from 'react-router';
import MomentLightbox from '../../components/moments/MomentLightbox';
import EmptyState from '../../components/EmptyState';
import OwnPublicPageNotice from '../../components/public-page/OwnPublicPageNotice';
import { useOwnPublicPage } from '../../components/public-page/useOwnPublicPage';
import PageHeader from '../../components/PageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import LocationMismatchDialog from '../../components/LocationMismatchDialog';
import { useLocationMismatch } from '../../hooks/useLocationMismatch';
import { PUBLIC_VENUE, type PublicVenue } from './queries';
import { ROUND_BTN_SX } from './venueDetailsHelpers';
import VenueDetailsBody from './VenueDetailsBody';
import VenueHero from './VenueHero';

export default function VenueDetailsPage() {
  const { venueId = '' } = useParams();
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useQuery<{ publicVenue: PublicVenue | null }>(PUBLIC_VENUE, {
    variables: { venueId },
    skip: !venueId,
  });
  const { t } = useTranslation();
  const [snack, setSnack] = useState('');
  const [zoomIndex, setZoomIndex] = useState<number | null>(null);

  const venue = data?.publicVenue ?? null;
  useEntityPageMeta(venue?.venue_name);
  const ownPage = useOwnPublicPage(venue?.owner_user_id);
  const images: string[] = useMemo(() => venueImages(venue), [venue]);
  const locationPrompt = useLocationMismatch(
    venue ? { id: venue.location_id, zone: venue.locality } : null,
  );

  const copyLink = async () => {
    try {
      await navigator.clipboard?.writeText(globalThis.window.location.href);
      setSnack(t('mweb.venueDetailsPage.linkCopied'));
    } catch {
      setSnack(t('mweb.venueDetailsPage.copyUnavailable'));
    }
  };

  if (loading && !data) {
    return (
      <CircularProgress aria-label={t('mweb.a11y.loading')}
        data-testid="venue-details-loading"
        sx={{ display: 'block', mx: 'auto', my: 6 }}
      />
    );
  }

  if (error) {
    return (
      <Stack spacing={2} data-testid="venue-details-error">
        <PageHeader testId="venue-details-header" title={t('mweb.nav.venues')} onBack={() => navigate(-1)} />
        <EmptyState
          testId="venue-details-load-failed"
          icon={<ErrorOutlineIcon />}
          title={t('publicPage.hostPage.loadFailed')}
          actionLabel={t('publicPage.hostPage.retry')}
          onAction={() => {
            // A failed retry re-renders this state through `error` itself.
            refetch().catch(() => undefined);
          }}
        />
      </Stack>
    );
  }

  if (!venue) {
    return (
      <Stack spacing={2} data-testid="venue-details-missing">
        <PageHeader testId="venue-details-header" title={t('mweb.venueDetailsPage.venueNotFound')} onBack={() => navigate(-1)} />
        <EmptyState
          testId="venue-details-empty"
          icon={<StorefrontIcon />}
          title={t('mweb.venueDetailsPage.venueUnavailable')}
        />
      </Stack>
    );
  }

  const copyButton = (
    <DuncitIconButton
      aria-label={t('mweb.venueDetailsPage.copyLink')}
      title={t('mweb.venueDetailsPage.copyLink')}
      onClick={copyLink}
      sx={ROUND_BTN_SX}
      data-testid="venue-details-copy"
    >
      <ContentCopyIcon fontSize="small" />
    </DuncitIconButton>
  );

  return (
    <Stack spacing={2.5} sx={{ pb: 4 }} data-testid="venue-details-screen">
      <PageHeader testId="venue-details-header" title={venue.venue_name} onBack={() => navigate(-1)} right={copyButton} />

      {ownPage && <OwnPublicPageNotice kind="VENUE" />}

      <VenueHero images={images} venueName={venue.venue_name} onOpen={setZoomIndex} />

      <VenueDetailsBody venue={venue} images={images} ownPage={ownPage} onOpenImage={setZoomIndex} onRefresh={refetch} />

      <MomentLightbox
        moments={images.map((url) => ({ url }))}
        index={zoomIndex}
        onClose={() => setZoomIndex(null)}
        onIndexChange={setZoomIndex}
      />

      <LocationMismatchDialog kind="VENUE" {...locationPrompt} />
      <Snackbar open={!!snack} autoHideDuration={2200} message={snack} onClose={() => setSnack('')} />
    </Stack>
  );
}
