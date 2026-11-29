import { isOwnPublicPage } from '@duncit/utils';

import { useMe } from '@/hooks/useMe';

/**
 * Whether the signed-in viewer owns the public page they are on — the venue's
 * owner on its screen or dish screens, the host on their host page. Signed out,
 * or before the account has loaded, it is a visitor's page. mWeb twin:
 * components/public-page/useOwnPublicPage.
 */
export function useOwnPublicPage(ownerId: string | null | undefined): boolean {
  const { data } = useMe();
  return isOwnPublicPage(data?.me?.user_id, ownerId);
}
