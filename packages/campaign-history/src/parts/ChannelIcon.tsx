import type { ComponentType } from 'react';
import type { SvgIconProps } from '@mui/material';
import AlternateEmailIcon from '@mui/icons-material/AlternateEmail';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import DonutLargeIcon from '@mui/icons-material/DonutLarge';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import FacebookIcon from '@mui/icons-material/Facebook';
import InstagramIcon from '@mui/icons-material/Instagram';
import LinkedInIcon from '@mui/icons-material/LinkedIn';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import WebAssetOutlinedIcon from '@mui/icons-material/WebAssetOutlined';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import XIcon from '@mui/icons-material/X';
import YouTubeIcon from '@mui/icons-material/YouTube';
import type { CampaignChannel } from '@duncit/utils';

const ICONS: Readonly<Record<CampaignChannel, ComponentType<SvgIconProps>>> = {
  EMAIL: EmailOutlinedIcon,
  WHATSAPP: WhatsAppIcon,
  NOTIFICATION: NotificationsOutlinedIcon,
  POPUP: WebAssetOutlinedIcon,
  // The ring a status is drawn with.
  STATUS: DonutLargeIcon,
  INSTAGRAM: InstagramIcon,
  FACEBOOK: FacebookIcon,
  // Material has no Threads mark; the @ glyph is how Threads names a profile.
  THREADS: AlternateEmailIcon,
  YOUTUBE: YouTubeIcon,
  LINKEDIN: LinkedInIcon,
  X: XIcon,
};

/**
 * A channel's mark in the surrounding ink; a loudhailer for one this build does not know.
 * Decorative: every place that draws one also names the channel in text beside it.
 */
export function ChannelIcon({ channel, ...props }: Readonly<{ channel: CampaignChannel } & SvgIconProps>) {
  const Icon = ICONS[channel] ?? CampaignOutlinedIcon;
  return <Icon aria-hidden focusable="false" {...props} />;
}
