import { useEffect, useMemo, useState } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { sharedVenueCity } from '@duncit/utils';
import { Box, Chip, CircularProgress, Stack, Typography } from '@mui/material';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import VenueExploreCard, { type ExploreVenue } from './VenueExploreCard';
import SearchPillField from '../pod-list/SearchPillField';
import AdCard from '../../components/ads/AdCard';
import EmptyState from '../../components/EmptyState';
import { interleaveAds, isAdEntry } from '../../components/ads/AdSlot';
import { useActiveAds } from '../../components/ads/useActiveAds';
import { useTranslation } from '../../i18n/useTranslation';
import { useVenueHostTerms } from '../../hooks/useVenueHostTerms';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

export const VENUES_EXPLORE = gql`
  query VenuesExplore($location_id: ID, $search: String, $super_category_id: ID) {
    publicVenues(location_id: $location_id, search: $search, super_category_id: $super_category_id) {
      id
      venue_name
      venue_type
      capacity
      cover_image_url
      gallery
      city
      state
      locality
      amenities
      pod_count
    }
  }
`;

const VENUES_GRID_SX = {
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
  gap: 2,
} as const;

/** Resolves the header tile's slug to the id `publicVenues` filters on. Same
 * root field the header already fetched, so cache-first answers it without a
 * second network call. */
const SUPER_CATEGORIES = gql`
  query VenuesSuperCategories {
    superCategories: categories(filter: { level: SUPER }) {
      id
      slug
    }
  }
`;

const SEARCH_DEBOUNCE_MS = 400;

interface Props {
  locationId: string;
  superCategorySlug?: string;
}

/** Venues discovery — venues in the header's selected location with a
 * server-side debounced search, filtered by the header's Super-category tiles.
 * Location is changed only from the header. Native twin: VenuesScreen. */
export default function VenuesPage({ locationId, superCategorySlug }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  // Debounce typing → one server search per pause.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data: catData } = useQuery<any>(SUPER_CATEGORIES, { fetchPolicy: 'cache-first' });
  const superCategoryId = useMemo(
    () =>
      superCategorySlug
        ? ((catData?.superCategories ?? []).find((c: any) => c.slug === superCategorySlug)?.id ??
          null)
        : null,
    [catData, superCategorySlug]
  );
  const { data, loading, error } = useQuery<any>(VENUES_EXPLORE, {
    variables: {
      location_id: locationId || null,
      search: search || null,
      super_category_id: superCategoryId,
    },
    fetchPolicy: 'cache-and-network',
  });
  const { ads } = useActiveAds('VENUE_LIST');
  const venues: ExploreVenue[] = data?.publicVenues ?? [];
  // A host sees each venue's minimums on its card; for anyone else this stays empty.
  const hostTerms = useVenueHostTerms(venues.map((venue) => venue.id)).byId;
  // The venues the host may pick for a pod (they host one of the host's
  // categories) — one tap narrows the list to them. Native twin: VenuesScreen.
  const [onlyMine, setOnlyMine] = useState(false);
  const suitable = venues.filter((venue) => hostTerms.get(venue.id)?.suits_host);
  const shown = onlyMine && suitable.length > 0 ? suitable : venues;
  const city = sharedVenueCity(shown);

  return (
    <Stack
      data-testid="venues-page"
      spacing={2}
      // Flex gap, so the screen-reader title out of the flow pushes nothing down.
      useFlexGap
      sx={{ width: '100%', pb: { xs: 10, sm: 8 } }}
    >
      {/* No visible title: the coral Venues tab already names the page, as on the
          native Venues tab (rule 27). The h1 is for screen readers only. */}
      <Typography component="h1" data-testid="venues-page-title" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>{t('mweb.nav.venues')}</Typography>
      <SearchPillField
        placeholder={t('mweb.venues.searchVenuesByNameTypeOr')}
        value={searchInput}
        onChange={setSearchInput}
        ariaLabel={t('mweb.venues.searchVenues')}
        testId="venues-search"
      />
      {suitable.length > 0 && (
        <Chip
          clickable
          data-testid="venues-only-my-categories"
          aria-pressed={onlyMine}
          color={onlyMine ? 'success' : 'default'}
          variant={onlyMine ? 'filled' : 'outlined'}
          icon={<CheckCircleIcon aria-hidden />}
          label={t('availability.hostTerms.onlyMyCategories')}
          onClick={() => setOnlyMine((value) => !value)}
          sx={{ alignSelf: 'flex-start' }}
        />
      )}
      {loading && !data && (
        <Box sx={{ display: 'grid', placeItems: 'center', py: 3 }} data-testid="venues-page-loading">
          <CircularProgress aria-label={t('mweb.a11y.loading')} size={22} />
        </Box>
      )}
      {!loading && error && (
        <Typography role="alert" variant="body2" color="error" data-testid="venues-page-error">
          {t('mweb.venues.loadFailed')}
        </Typography>
      )}
      {!loading && !error && venues.length === 0 && (
        <EmptyState
          testId="venues-empty"
          icon={<StorefrontOutlinedIcon />}
          title={t('mweb.venues.empty')}
        />
      )}
      {shown.length > 0 && (
        <Stack direction="row" data-testid="venues-heading" sx={{ alignItems: 'baseline', justifyContent: 'space-between', gap: 1, pt: 1 }}>
          <Typography component="h2" sx={{ fontSize: '1.125rem', fontWeight: 700 }}>
            {city ? t('mweb.venues.inCity', { vars: { city } }) : t('mweb.nav.venues')}
          </Typography>
          <Typography sx={{ fontSize: 13, fontWeight: 600, color: 'accent.main', flex: '0 0 auto' }}>
            {t('mweb.venues.venueCount', { count: shown.length })}
          </Typography>
        </Stack>
      )}
      {/* One card a row on a phone, two from `sm` up (tablets, foldables,
          desktop); a sponsored banner spans the whole row. Native twin:
          VenuesScreen. */}
      <Box data-testid="venues-grid" sx={{ ...VENUES_GRID_SX, ...RISE_CHILDREN_SX }}>
        {interleaveAds(shown, ads, 4).map((entry) =>
          isAdEntry(entry) ? (
            <Box key={entry.__ad.id} sx={{ gridColumn: '1 / -1' }}>
              <AdCard ad={entry.__ad} />
            </Box>
          ) : (
            <VenueExploreCard
              key={entry.id}
              venue={entry}
              terms={hostTerms.get(entry.id)}
              onOpen={() => navigate(`/venue/${entry.id}`)}
            />
          ),
        )}
      </Box>
    </Stack>
  );
}
