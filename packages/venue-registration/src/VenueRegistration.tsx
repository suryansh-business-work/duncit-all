import type { ComponentProps, ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, CircularProgress, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { PublishPageCard } from '@duncit/public-page';
import { NO_FOOD_LIMITS, RegisterVenueForm, type RegisterVenueMode, type VenueRegistrationConfig } from './register-venue';
import { MY_VENUE, REGISTRATION_CONFIG } from './queries';

const EMPTY_CONFIG: VenueRegistrationConfig = {
  venue_types: [],
  doc_types: [],
  gstin_doc_type: '',
  pan_doc_type: '',
  capacity_item_limit: 50,
  amenities: [],
  facilities: [],
  security: [],
  food_diets: [],
  food_spice_levels: [],
  ...NO_FOOD_LIMITS,
};

type RegisterVenueFormProps = ComponentProps<typeof RegisterVenueForm>;

/** What `MY_VENUE` answers, as far as this page reads it itself. */
interface MyVenueData {
  me: { full_name?: string | null; first_name?: string | null; last_name?: string | null; email?: string | null } | null;
  myVenue: { id: string; status: string; venue_name?: string | null; reviewer_notes?: string | null } | null;
  locations: RegisterVenueFormProps['locations'];
}

/** What the page's own header shows: the venue's name (or the page's), and its application status. */
export interface VenueRegistrationHeader {
  title: string;
  status?: string;
}

export interface VenueRegistrationProps {
  /** The venue to open; none starts a new application, resuming an open draft. */
  venueId?: string;
  /** Open the owner's latest venue whatever its status. */
  current?: boolean;
  /** Each app draws its own page header around the shared form. */
  header: (info: VenueRegistrationHeader) => ReactNode;
  onSubmitted: (venueId: string) => void;
  /** One line on how to fill the form, drawn under its section tabs. */
  intro?: ReactNode;
}

/** SUBMITTED is read-only while under review; APPROVED allows its own few edits. */
function modeOf(status: string | undefined): RegisterVenueMode {
  if (status === 'SUBMITTED') return 'view';
  if (status === 'APPROVED') return 'edit-approved';
  return 'register';
}

function StatusAlerts({ status, notes }: Readonly<{ status?: string; notes?: string | null }>) {
  const { t } = useTranslation();
  if (status === 'SUBMITTED') return <Alert severity="info">{t('partners.page.applicationUnderReviewViewOnly')}</Alert>;
  if (status === 'APPROVED') {
    return (
      <Alert severity="success" data-testid="register-venue-approved-alert">
        {t('partners.registerVenuePage.approvedEditHint')}
      </Alert>
    );
  }
  if (status === 'REJECTED') {
    return (
      <Alert severity="error">
        {t('partners.registerVenuePage.rejectedHint', {
          vars: { notes: notes || t('partners.registerVenuePage.seeNotes') },
        })}
      </Alert>
    );
  }
  return null;
}

/**
 * Registering a venue, and editing one: the same page on every web surface. It
 * reads the owner's venue and the registration settings, says where the
 * application stands, and draws the form in the mode that status allows.
 */
export default function VenueRegistration({ venueId, current = false, header, onSubmitted, intro }: Readonly<VenueRegistrationProps>) {
  const { t } = useTranslation();
  const { data, loading, refetch } = useQuery<MyVenueData>(MY_VENUE, {
    variables: { venue_id: venueId ?? null },
    fetchPolicy: 'cache-and-network',
  });
  const configQuery = useQuery<{ venueRegistrationConfig: VenueRegistrationConfig }>(REGISTRATION_CONFIG);
  const config: VenueRegistrationConfig = configQuery.data?.venueRegistrationConfig ?? EMPTY_CONFIG;

  const account = data?.me;
  const accountName = account?.full_name || [account?.first_name, account?.last_name].filter(Boolean).join(' ');
  const myVenue = data?.myVenue ?? null;

  // A new application only resumes an open draft; a named or current venue always opens.
  const resumable = myVenue?.status === 'DRAFT' || myVenue?.status === 'REJECTED';
  const venue = venueId || current || resumable ? myVenue : null;
  const status = venue?.status;
  const notFound = Boolean(venueId) && !loading && !myVenue;

  if ((loading && !data) || (configQuery.loading && !configQuery.data)) {
    return (
      <Stack sx={{ alignItems: 'center', py: 6 }}>
        <CircularProgress size={28} aria-label={t('shell.a11y.loading')} />
      </Stack>
    );
  }

  const title = venue
    ? venue.venue_name || t('partners.registerVenuePage.yourVenue')
    : t('partners.common.registerYourVenue');

  return (
    <Stack spacing={2} sx={{ width: '100%' }}>
      {header({ title, status })}
      <StatusAlerts status={status} notes={venue?.reviewer_notes} />
      {venue && status === 'APPROVED' && <PublishPageCard kind="VENUE" refId={venue.id} title={venue.venue_name ?? ''} />}
      {notFound ? (
        <Alert severity="error" data-testid="register-venue-not-found">
          {t('partners.page.thisVenueRegistrationWasNotFound')}
        </Alert>
      ) : (
        <RegisterVenueForm
          venue={venue}
          locations={data?.locations ?? []}
          account={{ name: accountName, email: account?.email || '' }}
          config={config}
          mode={modeOf(status)}
          onPersisted={() => refetch()}
          onSubmitted={onSubmitted}
          intro={intro}
        />
      )}
    </Stack>
  );
}
