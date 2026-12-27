import type { SvgIconComponent } from '@mui/icons-material';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import CardGiftcardRoundedIcon from '@mui/icons-material/CardGiftcardRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import LocalOfferRoundedIcon from '@mui/icons-material/LocalOfferRounded';
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded';
import PetsRoundedIcon from '@mui/icons-material/PetsRounded';
import StarRoundedIcon from '@mui/icons-material/StarRounded';

import type { StoreBannerIcon, StoreBannerTheme } from '../../graphql/banners';
import { STORE_TOKENS as T } from '../../theme/tokens';

/** Each look's fill and its words' ink: 4.5:1 or better in the light and the dark look. */
export const BANNER_LOOK: Readonly<Record<StoreBannerTheme, { bgcolor: string; color: string }>> = {
  INK: { bgcolor: T.navBar, color: T.onBrand },
  RED: { bgcolor: T.brand, color: T.onBrand },
  SAND: { bgcolor: T.brandTint, color: T.ink },
  LIGHT: { bgcolor: T.surface, color: T.ink },
};

const ICONS: Readonly<Record<Exclude<StoreBannerIcon, 'NONE'>, SvgIconComponent>> = {
  GIFT: CardGiftcardRoundedIcon,
  OFFER: LocalOfferRoundedIcon,
  DELIVERY: LocalShippingRoundedIcon,
  MEGAPHONE: CampaignRoundedIcon,
  STAR: StarRoundedIcon,
  PAW: PetsRoundedIcon,
  INFO: InfoOutlinedIcon,
};

/** The strip's icon. Decorative: its text says it all. */
export function BannerIcon({ icon }: Readonly<{ icon: StoreBannerIcon }>) {
  if (icon === 'NONE') return null;
  const Glyph = ICONS[icon];
  return <Glyph aria-hidden sx={{ fontSize: 20, flexShrink: 0 }} />;
}
