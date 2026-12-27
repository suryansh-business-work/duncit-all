import type { ComponentType } from 'react';
import { Stack } from '@mui/material';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import FacebookIcon from '@mui/icons-material/Facebook';
import InstagramIcon from '@mui/icons-material/Instagram';
import LinkedInIcon from '@mui/icons-material/LinkedIn';
import PublicRoundedIcon from '@mui/icons-material/PublicRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import XIcon from '@mui/icons-material/X';
import YouTubeIcon from '@mui/icons-material/YouTube';
import { DuncitIconButton } from '@duncit/buttons';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

/** A network's mark, by the word its address carries. */
const MARKS: readonly (readonly [string, ComponentType<SvgIconProps>])[] = [
  ['instagram.', InstagramIcon],
  ['facebook.', FacebookIcon],
  ['youtube.', YouTubeIcon],
  ['linkedin.', LinkedInIcon],
  ['whatsapp.', WhatsAppIcon],
  ['//wa.me', WhatsAppIcon],
  ['//x.com', XIcon],
  ['twitter.', XIcon],
];

const markOf = (url: string) => MARKS.find(([word]) => url.toLowerCase().includes(word))?.[1] ?? PublicRoundedIcon;

/** The operator's social pages as round marks; each opens in a new tab and says whose it is. */
export function FooterSocial() {
  const { t } = useStoreT();
  const { social_links: links } = useStoreSettings();
  if (links.length === 0) return null;
  return (
    <Stack component="ul" direction="row" aria-label={t('ecommStore.footer.social')} sx={{ listStyle: 'none', m: 0, p: 0, gap: '10px', flexWrap: 'wrap' }}>
      {links.map((link) => {
        const Mark = markOf(link.url);
        return (
          <li key={link.url}>
            <DuncitIconButton
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('ecommStore.footer.followOn', { vars: { name: link.label } })}
              sx={{ width: 48, height: 48, color: 'inherit', bgcolor: T.navBarHover, '&:hover': { bgcolor: T.onBrand, color: T.navBar } }}
            >
              <Mark />
            </DuncitIconButton>
          </li>
        );
      })}
    </Stack>
  );
}
