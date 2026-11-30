import { isOwnPublicPage } from '@duncit/utils';
import { useUserInfo } from '../../user-info/useUserInfo';

/**
 * Whether the signed-in viewer owns the public page they are on — the venue's
 * owner on its page or dish pages, the host on their host page. Signed out, or
 * before the account has loaded, it is a visitor's page. Native twin:
 * hooks/useOwnPublicPage.
 */
export function useOwnPublicPage(ownerId: string | null | undefined): boolean {
  const { me } = useUserInfo();
  return isOwnPublicPage(me?.user_id, ownerId);
}
