import { useState } from 'react';
import BuildIcon from '@mui/icons-material/BuildOutlined';
import CheckIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import ShieldIcon from '@mui/icons-material/ShieldOutlined';
import { Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import SectionHeader from '../../components/SectionHeader';
import { useTranslation } from '../../i18n/useTranslation';
import { VenueChipsSection } from '../venues-page/VenueInfoSections';
import type { PublicVenue } from './queries';

/** How many items show before "Show all". */
const PREVIEW = 4;

/** Amenities, facilities and security as one short grid; "Show all" opens the
 * three full groups. Native twin: details/venue/VenueOffers. */
export default function VenueOffers({ venue }: Readonly<{ venue: PublicVenue }>) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const groups = [
    { key: 'amenities', title: t('mweb.common.amenities'), items: venue.amenities ?? [], Icon: CheckIcon },
    { key: 'facilities', title: t('mweb.common.facilities'), items: venue.facilities ?? [], Icon: BuildIcon },
    { key: 'security', title: t('mweb.common.venueSecurity'), items: venue.security ?? [], Icon: ShieldIcon },
  ];
  const items = groups.flatMap((group) => group.items.map((item) => ({ item, key: `${group.key}-${item}`, Icon: group.Icon })));
  if (items.length === 0) return null;

  return (
    <Stack spacing={1.5} data-testid="venue-offers">
      <SectionHeader testId="venue-offers-header" title={t('mweb.venueDetailsPage.offers')} />
      {all ? (
        groups.map((group) => <VenueChipsSection key={group.key} title={group.title} items={group.items} />)
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
          {items.slice(0, PREVIEW).map(({ item, key, Icon }) => (
            <Stack key={key} direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
              <Box aria-hidden sx={{ width: 44, height: 44, flexShrink: 0, borderRadius: 2, bgcolor: 'action.hover', color: 'accent.main', display: 'grid', placeItems: 'center' }}>
                <Icon fontSize="small" />
              </Box>
              <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
                {item}
              </Typography>
            </Stack>
          ))}
        </Box>
      )}
      {items.length > PREVIEW && (
        <DuncitButton data-testid="venue-offers-toggle" variant="text" aria-expanded={all} onClick={() => setAll((open) => !open)} sx={{ alignSelf: 'flex-start' }}>
          {all ? t('mweb.venueDetailsPage.showLess') : t('mweb.venueDetailsPage.showAll', { vars: { count: items.length } })}
        </DuncitButton>
      )}
    </Stack>
  );
}
