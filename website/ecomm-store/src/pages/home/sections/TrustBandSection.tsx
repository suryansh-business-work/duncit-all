import { Box, Typography } from '@mui/material';

import { StoreImage } from '../../../components/StoreImage';
import type { StorePetType } from '../../../graphql/settings';
import { useSeen } from '../../../lib/useSeen';
import { useStoreT } from '../../../i18n';
import { CONTENT_SX, FULL_BLEED_SX } from '../../../theme/layout';
import { withMotion } from '../../../theme/motion';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import { ItemIcon } from './ItemIcon';
import type { SectionProps } from './types';

/** A pet standing on the band's bottom edge, whole. It gets up as the band comes into view. */
function Side({ pet, area }: Readonly<{ pet: StorePetType | undefined; area: string }>) {
  const { ref, seen } = useSeen<HTMLDivElement>();
  return (
    <Box ref={ref} sx={{ gridArea: area, alignSelf: 'end', overflow: 'clip', overflowClipMargin: '80px', width: '100%', maxWidth: { xs: 190, md: 340 }, mx: 'auto' }}>
      {/* The pets' own pictures leave room at both sides, which the words may use. */}
      {pet?.image_url ? <StoreImage src={pet.image_url} alt="" width={510} height={340} sx={{ width: '150%', ml: '-25%', objectPosition: 'bottom', ...withMotion({ transition: 'transform 700ms cubic-bezier(.2,.8,.2,1)', transform: seen ? 'none' : 'translateY(45%)' }) }} /> : null}
    </Box>
  );
}

/** TRUST_BAND, "Loved by pets": why shop here, on a full-width band with a pet at each side. */
export function TrustBandSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  if (section.items.length === 0) return null;
  const title = section.title || t('ecommStore.home.lovedByPets');
  const [first, second] = section.pet_types;
  return (
    <Box component="section" aria-label={title} sx={{ ...FULL_BLEED_SX, bgcolor: T.brandTint }}>
      <Box
        sx={{
          ...CONTENT_SX,
          display: 'grid',
          columnGap: { xs: '12px', md: '40px' },
          pt: { xs: '44px', md: '56px' },
          gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'minmax(0, 3fr) minmax(0, 6fr) minmax(0, 3fr)' },
          gridTemplateAreas: { xs: '"words words" "first second"', md: '"first words second"' },
        }}
      >
        <Side pet={first} area="first" />
        <Box sx={{ gridArea: 'words', position: 'relative', textAlign: 'center', alignSelf: 'center', pb: { xs: '32px', md: '56px' } }}>
          <Typography variant="h2">{title}</Typography>
          {section.subtitle ? <Typography sx={{ mt: '14px', color: T.muted }}>{section.subtitle}</Typography> : null}
          <Box
            component="ul"
            sx={{ listStyle: 'none', p: 0, m: 0, mt: { xs: '28px', md: '36px' }, display: 'grid', gap: { xs: '24px 12px', md: '28px 24px' }, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
          >
            {section.items.map((item) => (
              <Box component="li" key={item.id} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <ItemIcon src={item.image_url} plate={64} icon={34} />
                <Typography sx={{ mt: '12px', fontWeight: 600, fontSize: { md: '1.125rem' } }}>{item.title}</Typography>
                {item.subtitle ? <Typography sx={{ color: T.muted, fontSize: '0.9375rem' }}>{item.subtitle}</Typography> : null}
              </Box>
            ))}
          </Box>
        </Box>
        <Side pet={second} area="second" />
      </Box>
    </Box>
  );
}
