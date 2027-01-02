import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import RestaurantMenuIcon from '@mui/icons-material/RestaurantMenuRounded';
import { Box, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { TAB_PARAM } from '@duncit/tabs';
import { FOOD_TABLE_PARAM, FOOD_TABLE_QR_PARAM } from '@duncit/utils';
import PinnedBottomBar, { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';
import PublicReelsSection from '../../components/public-page/PublicReelsSection';
import { useTranslation } from '../../i18n/useTranslation';
import VenueImagesGrid from '../venues-page/VenueImagesGrid';
import VenuePodsSection from '../venues-page/VenuePodsSection';
import VenueFoodTabs from './food/VenueFoodTabs';
import { readFoodCart } from './food/foodStorage';
import type { PublicVenue } from './queries';
import VenueDuncitRatingCard from './VenueDuncitRatingCard';
import VenueFoodPreview from './VenueFoodPreview';
import VenueHostTermsCard from './VenueHostTermsCard';
import VenueInfoCard from './VenueInfoCard';
import VenueOffers from './VenueOffers';
import VenueSummary from './VenueSummary';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/** The links that mean "I came to order": a table sticker, or a chosen tab. */
const ORDER_PARAMS = [FOOD_TABLE_PARAM, FOOD_TABLE_QR_PARAM, TAB_PARAM];

interface Props {
  venue: PublicVenue;
  images: string[];
  ownPage: boolean;
  onOpenImage: (index: number) => void;
  onRefresh: () => Promise<unknown>;
}

/**
 * Everything under the venue's cover. A guest who came to order (a table
 * sticker, a chosen tab, or a cart already started) gets the full menu as
 * before; everyone else sees a short rail of dishes that opens it.
 * Native twin: details/VenueDetailsContent.
 */
export default function VenueDetailsBody({ venue, images, ownPage, onOpenImage, onRefresh }: Readonly<Props>) {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [hadCart] = useState(() => Object.keys(readFoodCart(venue.id)).length > 0);
  const menuRef = useRef<HTMLDivElement>(null);
  const [jumping, setJumping] = useState(false);

  const serves = venue.offers_food;
  const menuOpen =
    serves && (hadCart || venue.food_menu.length === 0 || ORDER_PARAMS.some((param) => searchParams.has(param)));

  useEffect(() => {
    if (jumping && menuOpen) {
      menuRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      setJumping(false);
    }
  }, [jumping, menuOpen]);

  const openMenu = () => {
    const next = new URLSearchParams(searchParams);
    next.set(TAB_PARAM, 'menu');
    setSearchParams(next);
    setJumping(true);
  };

  const events = [
    // Requesting an event of yourself makes no sense, so the owner gets no request card.
    <VenuePodsSection key="pods" venueId={venue.id} venueName={ownPage ? undefined : venue.venue_name} />,
    <PublicReelsSection key="reels" venueId={venue.id} />,
  ];
  const preview = serves && !menuOpen;

  return (
    <Stack spacing={3} sx={{ pb: preview ? PINNED_BAR_ROOM : 0, ...RISE_CHILDREN_SX }} data-testid="venue-details-body">
      <VenueSummary venue={venue} />
      <VenueInfoCard venue={venue} />
      {menuOpen ? (
        <Box ref={menuRef}>
          <VenueFoodTabs venue={venue} events={events} onRefresh={onRefresh} />
        </Box>
      ) : (
        events
      )}
      {preview && <VenueFoodPreview venue={venue} onOpen={openMenu} />}
      <VenueOffers venue={venue} />
      <VenueImagesGrid images={images} venueName={venue.venue_name} onOpen={onOpenImage} videos={venue.videos} />
      {/* Duncit's own rating of the venue; a Google rating is never shown to guests. */}
      <VenueDuncitRatingCard venueId={venue.id} />
      {/* Hosts only: the venue's fees and minimums, and the way to start a pod here. */}
      <VenueHostTermsCard venueId={venue.id} />
      {preview && (
        <PinnedBottomBar testId="venue-bottom-bar">
          <DuncitButton fullWidth variant="contained" data-testid="venue-order-food" startIcon={<RestaurantMenuIcon />} onClick={openMenu}>
            {t('mweb.venueDetailsPage.orderFood')}
          </DuncitButton>
        </PinnedBottomBar>
      )}
    </Stack>
  );
}
