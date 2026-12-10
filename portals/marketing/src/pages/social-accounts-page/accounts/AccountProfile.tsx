import { Link, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { webLink } from '../../competitors/format';
import type { SocialAccount } from '../queries';

interface Props {
  account: Pick<SocialAccount, 'id' | 'bio' | 'website' | 'following' | 'media_count'>;
}

/**
 * What the profile says about itself, on networks that give it (Instagram):
 * how many it follows and has posted, its bio and its website. A count the
 * network did not give is left out, never shown as 0; nothing given, nothing shown.
 */
export default function AccountProfile({ account }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const counts = [
    typeof account.following === 'number' ? t('marketing.social.following', { count: account.following, vars: { total: account.following.toLocaleString(locale) } }) : '',
    typeof account.media_count === 'number' ? t('marketing.social.profilePosts', { count: account.media_count, vars: { total: account.media_count.toLocaleString(locale) } }) : '',
  ].filter(Boolean);
  const bio = account.bio?.trim() ?? '';
  const site = webLink(account.website?.trim() ?? '');
  if (counts.length === 0 && !bio && !site) return null;

  return (
    <>
      {counts.length > 0 && (
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }} data-testid={`social-profile-counts-${account.id}`}>
          {counts.join(' · ')}
        </Typography>
      )}
      {bio && (
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary', whiteSpace: 'pre-line' }} data-testid={`social-profile-bio-${account.id}`}>
          {bio}
        </Typography>
      )}
      {site && (
        <Typography variant="caption" component="p">
          <Link href={site} target="_blank" rel="noopener noreferrer" data-testid={`social-profile-website-${account.id}`}>
            {t('marketing.social.profileWebsite', { vars: { url: site } })}
          </Link>
        </Typography>
      )}
    </>
  );
}
