import { Box, Card, CardActionArea, Chip, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutlined';
import { radii } from '@duncit/auth-tokens';
import { venueCardFacts, venueImages, type VenueCardFact, type VenueHostTerms } from '@duncit/utils';
import CategoryPill from '../../components/CategoryPill';
import VenueCardMedia from './VenueCardMedia';
import VenueCardTerms from './VenueCardTerms';
import { useTranslation } from '../../i18n/useTranslation';

const FACT_ICON: Record<VenueCardFact['key'], typeof PeopleOutlineIcon> = {
  capacity: PeopleOutlineIcon,
  amenity: CheckCircleOutlineIcon,
  pods: GroupsRoundedIcon,
};

export interface ExploreVenue {
  id: string;
  venue_name: string;
  venue_type?: string | null;
  capacity?: number | null;
  cover_image_url?: string | null;
  gallery?: string[] | null;
  city?: string | null;
  locality?: string | null;
  state?: string | null;
  amenities?: string[] | null;
  pod_count?: number | null;
}

/** A venue on the Venues list: its photos edge to edge with the type on them,
 * the name and locality, its facts, and for a host the venue's minimums
 * (`terms`) and a green "Fits your category". Native twin: hosts-venues/VenueCard. */
export default function VenueExploreCard({
  venue,
  onOpen,
  terms,
}: Readonly<{ venue: ExploreVenue; onOpen: () => void; terms?: VenueHostTerms }>) {
  const { t } = useTranslation();
  const location = [venue.locality, venue.city, venue.state].filter(Boolean).join(' · ');
  const facts = venueCardFacts(venue, t);
  const label = [venue.venue_name, venue.venue_type, location, ...facts.map((fact) => fact.text)]
    .filter(Boolean)
    .join(', ');
  return (
    <Card sx={{ p: 0, border: 0, overflow: 'hidden', borderRadius: `${radii.xs}px` }}>
      {/* The slider owns its own taps (arrows must not navigate), so it sits
          outside the action area rather than inside it. */}
      <Box sx={{ position: 'relative' }}>
        <VenueCardMedia images={venueImages(venue)} venueName={venue.venue_name} onOpen={onOpen} />
        {venue.venue_type && <CategoryPill label={venue.venue_type} />}
      </Box>
      <CardActionArea onClick={onOpen} aria-label={label} data-testid={`venue-card-${venue.id}`}>
        <Stack spacing={0.5} sx={{ p: 2 }}>
          <Typography noWrap sx={{ fontSize: '1.125rem', fontWeight: 700, lineHeight: '26px' }}>
            {venue.venue_name}
          </Typography>
          {location && (
            <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>
              {location}
            </Typography>
          )}
          {facts.length > 0 && (
            <Stack direction="row" useFlexGap data-testid={`venue-card-facts-${venue.id}`} sx={{ flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, pt: 1 }}>
              {facts.map((fact) => {
                const Icon = FACT_ICON[fact.key];
                return (
                  <Stack key={fact.key} direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                    <Icon aria-hidden sx={{ fontSize: 18, color: 'accent.main' }} />
                    <Typography sx={{ fontSize: 13 }}>{fact.text}</Typography>
                  </Stack>
                );
              })}
            </Stack>
          )}
          {terms?.suits_host && (
            <Chip
              size="small"
              color="success"
              variant="outlined"
              icon={<CheckCircleIcon aria-hidden />}
              label={t('availability.hostTerms.fitsCategory')}
              data-testid={`venue-card-fits-${venue.id}`}
              sx={{ alignSelf: 'flex-start', mt: 0.5 }}
            />
          )}
          {terms && <VenueCardTerms venueId={venue.id} terms={terms} />}
        </Stack>
      </CardActionArea>
    </Card>
  );
}
