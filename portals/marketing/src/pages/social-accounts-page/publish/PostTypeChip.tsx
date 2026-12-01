import { Chip } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { SocialPostType } from '../publish.queries';

/** How a post shows, where that is not simply in the feed. */
export default function PostTypeChip({ type }: Readonly<{ type: SocialPostType }>) {
  const { t } = useTranslation();
  if (type === 'FEED') return null;
  return <Chip size="small" variant="outlined" label={type === 'REEL' ? t('marketing.social.postTypeReel') : t('marketing.social.postTypeStory')} />;
}
