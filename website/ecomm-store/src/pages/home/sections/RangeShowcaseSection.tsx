import { Box } from '@mui/material';

import { SectionHeading } from '../../../components/SectionHeading';
import { RangeBanner } from './RangeBanner';
import { RangeCard } from './RangeCard';
import type { SectionProps } from './types';

/** RANGE_SHOWCASE, "Explore Our Range": one card runs as a wide banner; two or more stand side by side, stacked on a phone. */
export function RangeShowcaseSection({ section }: Readonly<SectionProps>) {
  const [first] = section.items;
  if (!first) return null;
  const single = section.items.length === 1;
  return (
    <Box component="section" aria-label={section.title || undefined}>
      {section.title ? <SectionHeading title={section.title} subtitle={section.subtitle} /> : null}
      {single ? (
        <RangeBanner item={first} />
      ) : (
        <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: { xs: 2, md: 3 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
          {section.items.map((item) => (
            <Box component="li" key={item.id}>
              <RangeCard item={item} />
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}
