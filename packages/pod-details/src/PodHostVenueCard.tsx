import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { Alert, Link, Stack, Typography } from '@mui/material';
import StorefrontIcon from '@mui/icons-material/Storefront';
import { radii } from '@duncit/auth-tokens';
import { InfoRow } from '@duncit/ui';
import SectionCard from './SectionCard';
import { useTranslation } from './i18n/useTranslation';

export const POD_HOST_VENUE = gql`
  query PodHostVenueDetail($id: ID!) {
    pod(pod_doc_id: $id, include_deleted: true) {
      id
      host_venue {
        name
        address
        landmark
        image_urls
        maps_url
        review_status
        rejection_reason
        commission_pct
      }
    }
  }
`;

const REVIEW_KEYS: Record<string, string> = {
  PENDING: 'podDetailsPanel.hostVenue.pending',
  APPROVED: 'podDetailsPanel.hostVenue.approved',
  REJECTED: 'podDetailsPanel.hostVenue.rejected',
};

const PHOTO_SX = { width: 96, height: 72, objectFit: 'cover', borderRadius: `${radii.xs}px`, display: 'block' } as const;

interface HostVenueDetail {
  pod: {
    host_venue: {
      name: string;
      address: string | null;
      landmark: string | null;
      image_urls: string[];
      maps_url: string;
      review_status: string;
      rejection_reason: string | null;
      commission_pct: number | null;
    } | null;
  } | null;
}

interface Props {
  pod: { id: string; venue_id?: string | null; pod_mode?: string | null };
}

/**
 * The venue of a pod held somewhere the host chose: a warning that it is not a
 * Duncit venue, what the host entered, and where Duncit's review stands. A pod
 * at a Duncit venue, or online, has none and asks for nothing.
 */
export default function PodHostVenueCard({ pod }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data } = useQuery<HostVenueDetail>(POD_HOST_VENUE, {
    variables: { id: pod.id },
    skip: !!pod.venue_id || pod.pod_mode === 'VIRTUAL',
  });
  const venue = data?.pod?.host_venue;
  if (!venue) return null;

  return (
    <SectionCard icon={<StorefrontIcon fontSize="small" />} title={t('podDetailsPanel.hostVenue.title')}>
      <Alert severity="warning" sx={{ mb: 1.5 }}>
        {t('podDetailsPanel.hostVenue.warning')}
      </Alert>
      <InfoRow variant="split" label={t('podDetailsPanel.hostVenue.name')} value={venue.name} />
      <InfoRow variant="split" label={t('podDetailsPanel.hostVenue.address')} value={venue.address || '—'} />
      <InfoRow variant="split" label={t('podDetailsPanel.hostVenue.landmark')} value={venue.landmark || '—'} />
      <InfoRow variant="split" label={t('podDetailsPanel.hostVenue.review')} value={t(REVIEW_KEYS[venue.review_status])} />
      {venue.commission_pct === null ? null : (
        <InfoRow variant="split" label={t('podDetailsPanel.hostVenue.commission')} value={`${venue.commission_pct}%`} />
      )}
      {venue.rejection_reason ? (
        <Typography variant="body2" sx={{ color: 'error.main', mt: 1 }}>
          {venue.rejection_reason}
        </Typography>
      ) : null}
      <Link href={venue.maps_url} target="_blank" rel="noreferrer" variant="body2" sx={{ display: 'inline-block', mt: 1 }}>
        {t('podDetailsPanel.hostVenue.openInMaps')}
      </Link>
      {venue.image_urls.length > 0 && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1.5, flexWrap: 'wrap' }}>
          {venue.image_urls.map((url, index) => (
            <a key={url} href={url} target="_blank" rel="noreferrer">
              <Stack component="img" src={url} alt={t('podDetailsPanel.hostVenue.photoAlt', { vars: { n: index + 1 } })} sx={PHOTO_SX} />
            </a>
          ))}
        </Stack>
      )}
    </SectionCard>
  );
}
