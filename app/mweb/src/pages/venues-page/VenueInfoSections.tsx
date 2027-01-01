import { Chip, Stack } from '@mui/material';
import SectionHeader from '../../components/SectionHeader';
import { SURFACE_SX } from '../../theme';

/** A soft pill on a surface card — venue type, capacity, tags, amenities. */
export const VENUE_CHIP_SX = { fontWeight: 600 } as const;

/** Amenities / Facilities / Security: a surface card of soft pills. Native
 * twin: the ChipsGroup in details/venue/VenueOffers. */
export function VenueChipsSection({ title, items }: Readonly<{ title: string; items?: string[] | null }>) {
  if (!items?.length) return null;
  const sectionId = `venue-chips-section-${title.toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <Stack spacing={1.5} sx={{ ...SURFACE_SX, p: 2 }} data-testid={sectionId}>
      <SectionHeader testId={`${sectionId}-header`} title={title} />
      <Stack direction="row" spacing={1} useFlexGap sx={{
        flexWrap: "wrap"
      }}>
        {items.map((item) => <Chip key={item} label={item} sx={VENUE_CHIP_SX} data-testid={`${sectionId}-${item}`} />)}
      </Stack>
    </Stack>
  );
}
