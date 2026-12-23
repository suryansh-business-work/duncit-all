import { Box } from '@mui/material';
import type { SvgIconComponent } from '@mui/icons-material';
import BoltIcon from '@mui/icons-material/Bolt';
import CampaignIcon from '@mui/icons-material/Campaign';
import CardGiftcardIcon from '@mui/icons-material/CardGiftcard';
import CelebrationIcon from '@mui/icons-material/Celebration';
import InfoIcon from '@mui/icons-material/InfoOutlined';
import LocalOfferIcon from '@mui/icons-material/LocalOffer';
import PercentIcon from '@mui/icons-material/Percent';
import RocketLaunchIcon from '@mui/icons-material/RocketLaunch';
import StarIcon from '@mui/icons-material/Star';
import type { BANNER_THEMES, STRIP_ICONS } from '@duncit/forms/schemas';

type Theme = (typeof BANNER_THEMES)[number];
type Icon = (typeof STRIP_ICONS)[number];

/**
 * A theme's colour in the console, from the portal's palette tokens. The
 * websites paint the real gradient (@duncit/brand experience stylesheet); this
 * is the swatch that names it.
 */
export const THEME_SWATCH: Readonly<Record<Theme, string>> = {
  BRAND: 'primary.main',
  SUNSET: 'warning.main',
  ROYAL: 'secondary.main',
  OCEAN: 'info.main',
  FOREST: 'success.main',
  GOLD: 'warning.dark',
  MIDNIGHT: 'grey.900',
  SITE: 'background.default',
};

/** The icon a strip shows, as the websites draw it (Material icons there too). */
export const STRIP_ICON: Readonly<Record<Exclude<Icon, 'NONE'>, SvgIconComponent>> = {
  GIFT: CardGiftcardIcon,
  OFFER: LocalOfferIcon,
  MEGAPHONE: CampaignIcon,
  STAR: StarIcon,
  BOLT: BoltIcon,
  CELEBRATION: CelebrationIcon,
  PERCENT: PercentIcon,
  ROCKET: RocketLaunchIcon,
  INFO: InfoIcon,
};

/** A round dot in a theme's colour, beside its name. Decorative: the name says it. */
export function ThemeSwatch({ theme }: Readonly<{ theme: Theme }>) {
  return <Box aria-hidden sx={{ width: 16, height: 16, flexShrink: 0, borderRadius: '50%', bgcolor: THEME_SWATCH[theme], border: 1, borderColor: 'divider' }} />;
}

/** A strip's icon, or nothing for NONE. Decorative: the select says its name. */
export function StripIconGlyph({ icon }: Readonly<{ icon: Icon }>) {
  if (icon === 'NONE') return null;
  const Glyph = STRIP_ICON[icon];
  return <Glyph aria-hidden fontSize="small" />;
}
