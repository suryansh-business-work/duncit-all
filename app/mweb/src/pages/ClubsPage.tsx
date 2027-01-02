import { useEffect, useMemo, useState } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert, CircularProgress, Stack, Typography } from '@mui/material';
import LocationOffOutlinedIcon from '@mui/icons-material/LocationOffOutlined';
import EmptyState from '../components/EmptyState';
import SearchPillField from './pod-list/SearchPillField';
import ClubsGroupedBody from './clubs-page/ClubsGroupedBody';
import { useNearClubIds } from './clubs-page/useNearClubIds';
import { useOpenCityParam } from './clubs-page/useOpenCityParam';
import ClubCategoryChips from './clubs-page/ClubCategoryChips';
import { scopeCategoryButtons, useSearchCategories, type SearchCategory } from './search-page/useSearchDiscovery';
import { OPEN_LOCATION_PICKER_EVENT } from '../components/app-header/queries';
import { useTranslation } from '../i18n/useTranslation';
import { openPod } from '../lib/open-pod';
import { clubCardFacts } from '@duncit/utils';

export const ALL_CLUBS = gql`
  query AllClubs($locationId: ID, $locality: String) {
    superCategories: categories(filter: { level: SUPER }) {
      id
      slug
    }
    locations {
      id
      location_name
      city
      location_image
    }
    clubs(filter: { is_active: true, location_id: $locationId, locality: $locality }) {
      id
      club_id
      club_name
      club_description
      category_id
      super_category_id
      location_id
      locality
      club_feature_images_and_videos {
        url
        type
      }
      followers_count
      is_verified
    }
    pods(filter: { is_active: true }) {
      id
      pod_id
      club_id
      club_slug
      pod_title
      pod_date_time
      pod_end_date_time
      pod_type
      pod_amount
      mandatory_charges_total
      no_of_spots
      pod_attendees
      seats_taken
      attendance {
        attended_seats
      }
      pod_images_and_videos {
        url
        type
      }
    }
  }
`;

interface ClubsPageProps {
  superCategorySlug?: string;
  locationId?: string;
  zoneName?: string;
}

export default function ClubsPage({
  superCategorySlug,
  locationId,
  zoneName,
}: Readonly<ClubsPageProps>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<any>(ALL_CLUBS, {
    variables: { locationId: locationId || undefined, locality: zoneName || undefined },
    fetchPolicy: 'cache-and-network',
  });
  const navigate = useNavigate();
  // The city opened from the city cards; the header's own location wins over it,
  // and changing the header location closes it.
  const [openCityId, setOpenCityId] = useOpenCityParam(locationId ?? '');
  const [q, setQ] = useState('');
  const nearIds = useNearClubIds(q);
  const [categoryId, setCategoryId] = useState('');
  const { all, buttons, matchesCategory } = useSearchCategories();
  const selectedSuperId = useMemo(
    () =>
      superCategorySlug
        ? ((data?.superCategories ?? []).find((s: any) => s.slug === superCategorySlug)?.id ?? null)
        : null,
    [data, superCategorySlug],
  );
  // Category chips follow the header's selected super category.
  // In name order, as the native chip row lists them.
  const categoryOptions = useMemo(
    () => [...scopeCategoryButtons(buttons, all, selectedSuperId)].sort((a, b) => a.name.localeCompare(b.name)),
    [buttons, all, selectedSuperId],
  );

  // Clear the chosen chip when the super category changes so a now-hidden chip
  // isn't left selected.
  useEffect(() => {
    setCategoryId('');
  }, [superCategorySlug]);
  // What each club's card names: its live pods, the next one and its category.
  const facts = useMemo(() => clubCardFacts<any, SearchCategory>(data?.pods ?? [], all), [data, all]);

  const clubs = useMemo(() => {
    const list = (data?.clubs ?? []).slice();
    const term = q.trim().toLowerCase();
    return list
      .filter((c: any) => !selectedSuperId || c.super_category_id === selectedSuperId)
      .filter((c: any) => matchesCategory(c, categoryId))
      .filter(
        (c: any) =>
          !term ||
          c.club_name?.toLowerCase().includes(term) ||
          c.club_description?.toLowerCase().includes(term) ||
          nearIds.has(c.id),
      )
      .sort((a: any, b: any) => a.club_name.localeCompare(b.club_name));
  }, [data, q, nearIds, categoryId, selectedSuperId, matchesCategory]);

  if (loading && !data)
    return (
      <Stack
        data-testid="clubs-loading"
        sx={{
          alignItems: "center",
          p: 6
        }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  if (error) return <Alert severity="error" data-testid="clubs-error">{error.message}</Alert>;

  // A location is applied but no club operates in that locality (vs. a search
  // that matched nothing) — drives the "No Clubs operating…" + Reset CTA.
  const locationHasNoClubs = Boolean(locationId) && (data?.clubs ?? []).length === 0;
  const clubsBody = (
    <ClubsGroupedBody
      clubs={clubs}
      locations={data?.locations ?? []}
      facts={facts}
      activeCityId={locationId || openCityId}
      onBack={!locationId && openCityId ? () => setOpenCityId('') : undefined}
      onOpenCity={setOpenCityId}
      onOpenClub={(club) => club.club_id && navigate(`/club/${club.club_id}`)}
      onOpenPod={(pod) => openPod(navigate, pod)}
    />
  );

  return (
    <Stack
      spacing={2}
      // Flex gap: the screen-reader title pushes nothing down, and the chip rail keeps its bleed.
      useFlexGap
      data-testid="clubs-screen"
      sx={{
        py: 0.5,
        minHeight: '100%',
      }}
    >
      {/* No visible title: the coral Clubs tab already names the page, as on the
          native Clubs tab (rule 27). The h1 is for screen readers only. */}
      <Typography component="h1" data-testid="clubs-page-title" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>{t('mweb.nav.clubs')}</Typography>
      <SearchPillField placeholder={t('mweb.common.searchClubs')} value={q} onChange={setQ} />
      <ClubCategoryChips
        categories={categoryOptions}
        selectedId={categoryId}
        onSelect={setCategoryId}
      />
      {locationHasNoClubs ? (
        <EmptyState
          testId="clubs-location-empty"
          icon={<LocationOffOutlinedIcon />}
          title={t('mweb.home.noClubsAtLocation')}
          actionLabel={t('mweb.home.resetLocation')}
          onAction={() => globalThis.dispatchEvent(new CustomEvent(OPEN_LOCATION_PICKER_EVENT))}
        />
      ) : (
        clubsBody
      )}
    </Stack>
  );
}
