import { gql } from '@apollo/client';
import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { Card, CardContent } from '@mui/material';
import { logs } from '@duncit/logs';
import { BrandSocialLinks } from '@duncit/ui';
import { BRAND_SOCIAL_LINKS_QUERY, type BrandSocialLink } from '@duncit/utils';

const BRAND_SOCIAL_LINKS = gql(BRAND_SOCIAL_LINKS_QUERY);

/**
 * "Follow Duncit" at the foot of the account page: Duncit's own profiles,
 * switched on in Marketing › Social Accounts › Profile Links. Draws nothing
 * while loading, on error, or when every network is off — it is last on the
 * page, so a late answer moves nothing. Native twin: components/BrandSocialRow.
 */
export default function BrandSocialSection() {
  const { data, error } = useQuery<{ brandSocialLinks: BrandSocialLink[] }>(BRAND_SOCIAL_LINKS);
  useEffect(() => {
    if (error) logs.mWeb.error('brand-social', 'links', { error });
  }, [error]);
  const links = data?.brandSocialLinks ?? [];
  if (links.length === 0) return null;
  return (
    <Card data-testid="account-brand-social">
      <CardContent>
        <BrandSocialLinks links={links} showTitle testId="account-brand-social-links" />
      </CardContent>
    </Card>
  );
}
