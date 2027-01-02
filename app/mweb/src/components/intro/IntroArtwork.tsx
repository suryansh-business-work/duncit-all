import type { JSX } from 'react';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import MailOutlineRoundedIcon from '@mui/icons-material/MailOutlineRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { Box, Chip, Stack } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import { AIRY } from '../ui-standard/layout';

export type IntroSlide = 'find' | 'meet' | 'ticket';

const FALLBACK_ICONS: Record<IntroSlide, JSX.Element> = {
  find: <ExploreOutlinedIcon sx={{ fontSize: 72 }} />,
  meet: <GroupsOutlinedIcon sx={{ fontSize: 72 }} />,
  ticket: <ConfirmationNumberOutlinedIcon sx={{ fontSize: 72 }} />,
};

/** Widths of the decorative bars under the ticket, left to right. */
const BARS = [4, 2, 6, 2, 3, 5, 2, 4, 6, 2, 3, 2, 5, 4, 2, 6, 3, 2];

/** A picture, repeating the list when there are fewer than the artwork shows. */
const pick = (pictures: readonly string[], index: number) => pictures[index % pictures.length];

function Picture({ src, width, height }: Readonly<{ src?: string; width: string; height: string }>) {
  return <Box component="img" src={src} alt="" sx={{ width, height, objectFit: 'cover', borderRadius: `${radii.xs}px`, display: 'block' }} />;
}

/** Three wide cards, stepped left and right. */
function CardStack({ pictures }: Readonly<{ pictures: readonly string[] }>) {
  return (
    <Stack spacing={2} sx={{ width: '100%', px: AIRY.gutter }}>
      {[0, 1, 2].map((index) => (
        <Box key={index} sx={{ width: '66%', alignSelf: index === 1 ? 'flex-end' : 'flex-start' }}>
          <Picture src={pick(pictures, index)} width="100%" height="12dvh" />
        </Box>
      ))}
    </Stack>
  );
}

/** Three portraits held like a hand of cards. */
function Fan({ pictures }: Readonly<{ pictures: readonly string[] }>) {
  return (
    <Stack direction="row" sx={{ width: '100%', justifyContent: 'center', alignItems: 'center' }}>
      {[-10, 0, 10].map((angle, index) => (
        <Box key={angle} sx={{ width: '44%', mx: '-8%', zIndex: angle === 0 ? 1 : 0, transform: `rotate(${angle}deg)` }}>
          <Picture src={pick(pictures, index)} width="100%" height="30dvh" />
        </Box>
      ))}
    </Stack>
  );
}

/** A ticket with the two places it can be sent. */
function Ticket({ pictures }: Readonly<{ pictures: readonly string[] }>) {
  const { t } = useTranslation();
  return (
    <Stack sx={{ width: '66%' }}>
      <Chip icon={<WhatsAppIcon />} color="success" label={t('mweb.podPending.whatsapp')} sx={{ alignSelf: 'flex-start', ml: -3, mb: -2, zIndex: 1, fontWeight: 700 }} />
      <Box sx={{ borderRadius: `${radii.xs}px`, bgcolor: 'background.paper', overflow: 'hidden' }}>
        <Picture src={pick(pictures, 0)} width="100%" height="18dvh" />
        <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'center', p: 2, height: 80, borderTop: 1, borderStyle: 'dashed', borderColor: 'divider' }}>
          {BARS.map((bar, index) => (
            <Box key={`${bar}-${String(index)}`} sx={{ width: bar, bgcolor: 'text.primary' }} />
          ))}
        </Stack>
      </Box>
      <Chip icon={<MailOutlineRoundedIcon />} color="primary" label={t('mweb.podPending.email')} sx={{ alignSelf: 'flex-end', mr: -3, mt: -2, fontWeight: 700 }} />
    </Stack>
  );
}

const ARTWORK = { find: CardStack, meet: Fan, ticket: Ticket };

/**
 * One slide's picture art, built from Admin's intro pictures. Decoration only:
 * the card below says what the slide is about. With no pictures, one large icon.
 */
export default function IntroArtwork({ slide, pictures }: Readonly<{ slide: IntroSlide; pictures: readonly string[] }>) {
  const Art = ARTWORK[slide];
  return (
    <Box
      aria-hidden
      data-testid={`intro-artwork-${slide}`}
      sx={{ flex: '0 0 100%', scrollSnapAlign: 'start', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
    >
      {pictures.length > 0 ? (
        <Art pictures={pictures} />
      ) : (
        <Box sx={{ width: 160, height: 160, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'action.hover' }}>
          {FALLBACK_ICONS[slide]}
        </Box>
      )}
    </Box>
  );
}
