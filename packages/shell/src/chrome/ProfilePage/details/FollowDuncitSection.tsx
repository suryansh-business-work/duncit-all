import { useEffect } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { createLogger } from '@duncit/logs';
import { BrandSocialLinks } from '@duncit/ui';
import { BRAND_SOCIAL_LINKS_QUERY, type BrandSocialLink } from '@duncit/utils';
import { brandSocialTitle } from '@duncit/i18n';
import { useTranslation } from '../../../i18n/useTranslation';
import { ProfileSection } from '../ProfileSection';

const logger = createLogger('portal');
const BRAND_SOCIAL_LINKS = gql(BRAND_SOCIAL_LINKS_QUERY);

/**
 * "Follow Duncit" on every portal's profile page (the Partners app included):
 * Duncit's own profiles, switched on in Marketing › Social Accounts › Profile
 * Links. Draws nothing while loading, on error (logged), or when every network
 * is off. mWeb twin: account-page/BrandSocialSection; app twin: BrandSocialRow.
 */
export function FollowDuncitSection() {
  const { t } = useTranslation();
  const { data, error } = useQuery<{ brandSocialLinks: BrandSocialLink[] }>(BRAND_SOCIAL_LINKS);
  useEffect(() => {
    if (error) logger.error('brand-social', 'links', { error });
  }, [error]);
  const links = data?.brandSocialLinks ?? [];
  if (links.length === 0) return null;
  return (
    <ProfileSection title={brandSocialTitle(t)} testId="profile-follow-duncit">
      <BrandSocialLinks links={links} testId="profile-follow-duncit-links" />
    </ProfileSection>
  );
}
